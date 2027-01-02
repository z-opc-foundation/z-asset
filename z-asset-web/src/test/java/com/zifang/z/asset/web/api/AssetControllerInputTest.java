package com.zifang.z.asset.web.api;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.zifang.util.core.meta.Result;
import com.zifang.z.asset.api.AssetTransitionRequest;
import com.zifang.z.asset.api.enums.AssetLifecycle;
import com.zifang.z.asset.core.domain.entity.ZAssetDO;
import com.zifang.z.asset.core.domain.mapper.ZAssetMapper;
import com.zifang.z.asset.core.service.AssetService;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.lang.reflect.Field;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * REST 面脏入参自守卫：空串筛选、缺字段的流转请求都不能把接口打成 500 或把列表筛成空表。
 */
class AssetControllerInputTest {

    private AssetController controller;
    private ZAssetMapper mapper;
    private AssetService assetService;

    @BeforeAll
    static void initLambdaCache() {
        // LambdaQueryWrapper 解析 ZAssetDO::getXxx 依赖 MyBatis-Plus 的实体缓存，单测里没有 Spring 帮它建，这里手工建一次
        if (TableInfoHelper.getTableInfo(ZAssetDO.class) == null) {
            TableInfoHelper.initTableInfo(new MapperBuilderAssistant(new MybatisConfiguration(), ""), ZAssetDO.class);
        }
    }

    @BeforeEach
    void setUp() throws Exception {
        controller = new AssetController();
        mapper = mock(ZAssetMapper.class);
        assetService = mock(AssetService.class);
        inject("assetMapper", mapper);
        inject("assetService", assetService);
        when(mapper.selectList(any())).thenReturn(Collections.<ZAssetDO>emptyList());
    }

    private void inject(String field, Object value) throws Exception {
        Field f = AssetController.class.getDeclaredField(field);
        f.setAccessible(true);
        f.set(controller, value);
    }

    /** 取出 controller.list 实际交给 mapper 的查询条件，并触发一次 SQL 渲染（参数在这时才进 map）。 */
    @SuppressWarnings("unchecked")
    private LambdaQueryWrapper<ZAssetDO> renderedWrapper() {
        ArgumentCaptor<Wrapper<ZAssetDO>> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(mapper).selectList(captor.capture());
        Wrapper<ZAssetDO> wrapper = captor.getValue();
        assertTrue(wrapper instanceof LambdaQueryWrapper, "列表查询应使用 LambdaQueryWrapper");
        LambdaQueryWrapper<ZAssetDO> lambda = (LambdaQueryWrapper<ZAssetDO>) wrapper;
        assertTrue(lambda.getSqlSegment() != null);
        return lambda;
    }

    @Test
    @DisplayName("筛选条件全是空串 / 空白：视为未传，不生成任何 WHERE 条件")
    void blankFiltersAreIgnored() {
        Result<List<ZAssetDO>> result = controller.list("", "  ", "", " ");

        assertTrue(result.isSuccess());
        LambdaQueryWrapper<ZAssetDO> wrapper = renderedWrapper();
        String sql = wrapper.getSqlSegment();
        assertFalse(sql.contains("asset_category"), "空串筛选不应生成条件 SQL：" + sql);
        assertFalse(sql.contains("status"), "空串筛选不应生成条件 SQL：" + sql);
        assertFalse(sql.contains("owner"), "空串筛选不应生成条件 SQL：" + sql);
        assertFalse(sql.contains("staff_id"), "空串筛选不应生成条件 SQL：" + sql);
        assertTrue(wrapper.getParamNameValuePairs().isEmpty(),
                "空串/空白筛选不应变成查询参数，实际：" + wrapper.getParamNameValuePairs());
    }

    @Test
    @DisplayName("正常筛选值保留并去掉首尾空白")
    void filterValuesAreTrimmedAndKept() {
        controller.list(" PHYSICAL ", "IN_USE", "张三", " 1001 ");

        LambdaQueryWrapper<ZAssetDO> wrapper = renderedWrapper();
        Map<String, Object> params = wrapper.getParamNameValuePairs();
        assertTrue(params.containsValue("PHYSICAL"), "实际：" + params);
        assertTrue(params.containsValue("IN_USE"), "实际：" + params);
        assertTrue(params.containsValue("张三"), "实际：" + params);
        assertTrue(params.containsValue("1001"), "实际：" + params);
        assertFalse(params.containsValue(" PHYSICAL "), "值应去掉首尾空白：" + params);
    }

    @Test
    @DisplayName("流转缺 targetStatus：返回 400，而不是 valueOf(null) 抛 NPE 变 500")
    void transitionWithoutTargetStatusReturns400() {
        AssetTransitionRequest request = new AssetTransitionRequest();
        request.setAssetCode("A-1");

        Result<ZAssetDO> result = controller.transition(request);

        assertFalse(result.isSuccess());
        assertEquals(400, result.getCode());
        verifyNoInteractions(assetService);
    }

    @Test
    @DisplayName("流转缺 assetCode（空白）：返回 400 且不下发到服务层")
    void transitionWithBlankAssetCodeReturns400() {
        Result<ZAssetDO> result = controller.transition(new AssetTransitionRequest("  ", "IN_STOCK", null));

        assertFalse(result.isSuccess());
        assertEquals(400, result.getCode());
        verifyNoInteractions(assetService);
    }

    @Test
    @DisplayName("合法流转请求去掉首尾空白后下发到服务层")
    void validTransitionDelegatesToService() {
        ZAssetDO updated = new ZAssetDO();
        when(assetService.transitionWithOwnerRef("A-1", AssetLifecycle.IN_STOCK, "张三", null, null, null))
                .thenReturn(updated);

        Result<ZAssetDO> result = controller.transition(new AssetTransitionRequest(" A-1 ", " IN_STOCK ", "张三"));

        assertTrue(result.isSuccess());
        assertSame(updated, result.getData());
        verify(assetService).transitionWithOwnerRef("A-1", AssetLifecycle.IN_STOCK, "张三", null, null, null);
    }
}
