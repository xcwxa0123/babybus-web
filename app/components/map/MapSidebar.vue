<template>
    <aside class="map-side">
        <!-- 顶部区域导览头：同步当前地图下钻范围 -->
        <div class="side-heading">
            <div class="scope-topline">
                <span class="side-kicker">AREA SCOPE</span>
                <button
                    v-if="parentScopeName"
                    type="button"
                    class="scope-back-btn"
                    :title="`返回 ${areaTrail[areaTrail.length - 2]?.name || '上一级'}`"
                    @click="emit('go-up')"
                >
                    <span class="back-arrow" aria-hidden="true">←</span>
                    <span>{{ parentScopeName }}</span>
                </button>
            </div>
            <div class="scope-title-row">
                <strong class="scope-name" :title="areaScope.name">{{ areaScope.name || '全国' }}</strong>
                <span class="scope-lv" :class="`lv-${areaScope.level || 'unknown'}`">
                    {{ levelText(areaScope.level) }}
                </span>
            </div>
            <span class="scope-hint">{{ scopeSubtitle }}</span>
        </div>

        <div class="side-tabs">
            <button
                v-for="t in SIDE_TABS"
                :key="t.key"
                type="button"
                class="side-tab"
                :class="{ active: sideTab === t.key }"
                @click="sideTab = t.key"
            >
                {{ t.label }}
            </button>
        </div>

        <div v-show="sideTab === 'lines'" class="side-body">
            <!-- 区域行动卡：支持单区下钻模式 & 多选模式开关 -->
            <div class="panel-header" :class="{ 'is-loading': loading, 'is-multi': multiSelect }">
                <div class="scope-card-meta">
                    <label class="multi-toggle" :class="{ disabled: loading || areaLocked }">
                        <span>多选区域</span>
                        <el-switch
                            :model-value="multiSelect"
                            size="small"
                            :disabled="loading || areaLocked"
                            @update:model-value="emit('update:multiSelect', Boolean($event))"
                        />
                    </label>
                    <div class="scope-stat-wrap">
                        <span class="scope-card-stat">{{ statusBadgeText }}</span>
                        <button
                            v-if="multiSelect && selectedAreas.length > 0 && !loading && !areaLocked"
                            type="button"
                            class="clear-selected-btn"
                            @click="emit('clear-selected-areas')"
                        >
                            清空
                        </button>
                    </div>
                </div>

                <!-- 多选模式下展示已勾选区域标签 -->
                <div v-if="multiSelect" class="multi-selection-box">
                    <div v-if="areaLocked" class="multi-empty-hint">
                        当前线路视图已锁定区域选择
                    </div>
                    <div v-else-if="areaChildrenCount === 0" class="multi-empty-hint">
                        当前已是末级，可先返回上一级后再点选多个区域
                    </div>
                    <div v-else-if="selectedAreas.length === 0" class="multi-empty-hint">
                        点击右侧地图区域勾选（不再下钻）
                    </div>
                    <div v-else class="selected-area-chips">
                        <span
                            v-for="area in selectedAreas"
                            :key="area.adcode"
                            class="selected-chip"
                        >
                            <span class="chip-name" :title="area.name">{{ area.name }}</span>
                            <button
                                type="button"
                                class="chip-remove"
                                :disabled="loading || areaLocked"
                                :title="`取消选中 ${area.name}`"
                                @click="emit('remove-selected-area', area.adcode)"
                            >
                                ×
                            </button>
                        </span>
                    </div>
                </div>

                <button
                    type="button"
                    class="scope-query-btn"
                    :class="{ 'is-busy': loading, 'is-ready': isCurrentQueryLoaded && !loading }"
                    :disabled="isQueryButtonDisabled"
                    @click="emit('query-or-stop')"
                >
                    <el-icon class="btn-icon">
                        <Close v-if="loading" />
                        <Refresh v-else-if="isCurrentQueryLoaded" />
                        <Aim v-else />
                    </el-icon>
                    <span>{{ actionButtonText }}</span>
                </button>
                <div v-if="loading" class="inline-progress-track" aria-hidden="true">
                    <div class="inline-progress-fill" :style="{ width: progressPercent + '%' }"></div>
                </div>
            </div>

            <div class="panel-body">
                <div class="panel-subhead">
                    <span class="subhead-title">线路列表</span>
                    <span class="count-badge">{{ displayLines.length }}</span>
                </div>

                <div v-if="loading && displayLines.length === 0" class="state-msg">
                    正在加载{{ multiSelect ? '所选区域' : `「${areaScope.name}」` }}线路数据…
                </div>
                <div v-else-if="loadError" class="state-msg error">{{ loadError }}</div>
                <div v-else-if="displayLines.length === 0" class="state-msg">
                    {{ emptyStateText }}
                </div>

                <div v-else ref="listScrollbarRef" class="panel-scrollbar">
                    <div
                        v-for="line in displayLines"
                        :key="line.id"
                        :data-line-id="line.id"
                        class="line-item"
                        :class="{ active: activeId === line.id }"
                        :style="{
                            '--line-color': line.color,
                            '--line-gradient': gradientOf(line.color, line.color2),
                        }"
                        @click="emit('select-line', line.id)"
                        @mouseenter="emit('preview-line', line.id)"
                        @mouseleave="emit('unpreview-line', line.id)"
                    >
                        <span class="color-dot"></span>
                        <div class="line-meta">
                            <div class="line-row-top">
                                <span class="line-name" :title="line.name">{{ line.name }}</span>
                                <span v-if="line.direc && line.direc !== line.id" class="dir-tag">双向</span>
                                <span v-if="line.busstops?.length" class="stop-count">{{ line.busstops.length }}站</span>
                            </div>
                            <div
                                v-if="line.start_stop || line.end_stop"
                                class="line-route-sub"
                                :title="`${line.start_stop || '-'} → ${line.end_stop || '-'}`"
                            >
                                {{ line.start_stop || '-' }} → {{ line.end_stop || '-' }}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- 站点/周边：保留扩展入口 -->
        <div v-show="sideTab !== 'lines'" class="side-body side-ph">
            <div class="ph-badge">{{ sideTab === 'stops' ? '站点查询' : '周边查询' }}</div>
            <p class="ph-title">即将上线</p>
            <p class="ph-sub">这个模块还在筹备中，先在地图上探索线路吧</p>
        </div>
    </aside>
</template>

<script setup lang="ts">
import { Aim, Close, Refresh } from '@element-plus/icons-vue';
import { computed, ref } from 'vue';
import { levelText } from '~/utils/busline';
import {
    gradientOf,
    type AreaScope,
    type BusLine,
    type LineLoadProgress,
    type SideTabKey,
} from '~/types/map';

const SIDE_TABS: { key: SideTabKey; label: string }[] = [
    { key: 'lines', label: '线路查询' },
    { key: 'stops', label: '站点查询' },
    { key: 'around', label: '周边查询' },
];

const props = defineProps<{
    areaScope: AreaScope;
    areaTrail: AreaScope[];
    areaLoading: boolean;
    areaLocked: boolean;
    areaChildrenCount: number;
    multiSelect: boolean;
    selectedAreas: AreaScope[];
    lines: BusLine[];
    displayLines: BusLine[];
    nearbyFilterActive: boolean;
    activeId: string | null;
    loading: boolean;
    loadError: string;
    progress: LineLoadProgress;
    loadedQueryKey: string | null;
    currentQueryKey: string;
    hasQueriedCurrentScope: boolean;
}>();

const emit = defineEmits<{
    'go-up': [];
    'update:multiSelect': [value: boolean];
    'remove-selected-area': [adcode: string];
    'clear-selected-areas': [];
    'query-or-stop': [];
    'select-line': [busId: string];
    'preview-line': [busId: string];
    'unpreview-line': [busId: string];
}>();

const sideTab = ref<SideTabKey>('lines');
const listScrollbarRef = ref<HTMLElement | null>(null);

const parentScopeName = computed(() => {
    if (props.areaTrail.length <= 1) return '';
    const parent = props.areaTrail[props.areaTrail.length - 2];
    if (!parent) return '上一级';
    return parent.adcode === '100000' ? '全国' : parent.name;
});

const progressPercent = computed(() => {
    const { loaded, total } = props.progress;
    if (!total) return 0;
    return Math.min(100, Math.round((loaded / total) * 100));
});

const isCurrentQueryLoaded = computed(
    () => !!props.currentQueryKey && props.loadedQueryKey === props.currentQueryKey && props.lines.length > 0
);

const isQueryButtonDisabled = computed(() => {
    if (props.loading) return false;
    if (props.areaLoading) return true;
    if (props.multiSelect && props.selectedAreas.length === 0) return true;
    return false;
});

const scopeSubtitle = computed(() => {
    if (props.areaLoading) return '正在加载下级行政区边界…';
    if (props.areaLocked) return '线路视图已加载 · 当前区域已锁定';
    if (props.multiSelect) {
        return props.areaChildrenCount > 0
            ? '多选模式已开启 · 点击地图勾选或取消区域'
            : '当前无子区域，可返回上级后多选';
    }
    if (props.areaScope.level === 'district') return '已至区县末级，自动/一键查看本区线网';
    if (props.areaScope.level === 'country') return '点击地图省份下钻，或开启多选/直接查询';
    return '点击地图区域继续下钻，或开启多选';
});

const statusBadgeText = computed(() => {
    if (props.loading) {
        const { drawn, total } = props.progress;
        return total ? `已绘 ${drawn} / 共 ${total} 条` : '正在请求数据…';
    }
    if (props.multiSelect) {
        return props.selectedAreas.length
            ? `已选 ${props.selectedAreas.length} 个`
            : '未选区域';
    }
    if (isCurrentQueryLoaded.value) {
        return `已加载 ${props.displayLines.length} 条`;
    }
    if (props.hasQueriedCurrentScope && props.lines.length === 0) {
        return '暂无入库线路';
    }
    if (props.areaScope.level === 'country' || props.areaScope.level === 'province') {
        return '数据量较大 · 分批绘制';
    }
    return '待加载当前区域';
});

const actionButtonText = computed(() => {
    if (props.loading) {
        return props.progress.total ? `停止加载 (${progressPercent.value}%)` : '停止加载';
    }
    if (props.multiSelect) {
        const n = props.selectedAreas.length;
        if (n === 0) return '请先点选地图区域';
        return isCurrentQueryLoaded.value ? `重新查询已选 (${n})` : `查询已选 ${n} 个区域线路`;
    }
    if (isCurrentQueryLoaded.value) {
        return '重新查询当前区域';
    }
    const levelLabelMap: Record<string, string> = {
        country: '查询全国全部线路',
        province: '查询全省全部线路',
        city: '查询全市全部线路',
        district: '查询本区全部线路',
        street: '查询本街道全部线路',
    };
    return levelLabelMap[props.areaScope.level] || '查询当前区域线路';
});

const emptyStateText = computed(() => {
    if (props.hasQueriedCurrentScope) {
        if (props.nearbyFilterActive) return '当前半径范围内暂未命中线路。';
        return props.multiSelect
            ? '所选区域暂未查到公交线路，可调整选中范围后再试。'
            : `「${props.areaScope.name}」暂未查到公交线路，可点击地图切换其它区域。`;
    }
    if (props.multiSelect) {
        return '在右侧地图点击选择一个或多个区域，然后点击上方按钮查询全部线路。';
    }
    if (props.areaScope.level === 'district') {
        return '点击上方按钮加载本区线路，或在地图中选择其它区县。';
    }
    return '点击右侧地图区域逐级下钻，或开启「多选区域」勾选多个板块一起查询。';
});

function scrollToLine(busId: string) {
    const escapedId =
        typeof CSS !== 'undefined' && CSS.escape
            ? CSS.escape(busId)
            : busId.replace(/["\\]/g, '\\$&');
    const container = listScrollbarRef.value;
    const item = container?.querySelector?.(`[data-line-id="${escapedId}"]`) as HTMLElement | null;
    if (!item || !container) return;

    const itemTop = container.scrollTop + item.getBoundingClientRect().top - container.getBoundingClientRect().top;
    const itemBottom = itemTop + item.offsetHeight;
    const visibleTop = container.scrollTop;
    const visibleBottom = visibleTop + container.clientHeight;
    if (itemTop < visibleTop) container.scrollTo({ top: itemTop - 8, behavior: 'smooth' });
    else if (itemBottom > visibleBottom) {
        container.scrollTo({ top: itemBottom - container.clientHeight + 8, behavior: 'smooth' });
    }
}

defineExpose({ scrollToLine });
</script>
