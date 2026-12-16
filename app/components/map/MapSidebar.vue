<template>
    <aside class="map-side">
        <!-- 顶部区域导览头：直接同步当前地图下钻范围，避免与页面大标题重复 -->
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
            <!-- 单按钮区域行动卡：无输入框、无 Search/全 按钮，一键查询当前下钻层级全部线路 -->
            <div class="panel-header" :class="{ 'is-loading': loading }">
                <div class="scope-card-meta">
                    <span class="scope-card-label">当前下钻范围</span>
                    <span class="scope-card-stat">{{ statusBadgeText }}</span>
                </div>
                <button
                    type="button"
                    class="scope-query-btn"
                    :class="{ 'is-busy': loading, 'is-ready': isCurrentScopeLoaded && !loading }"
                    :disabled="areaLoading"
                    @click="emit('query-or-stop')"
                >
                    <el-icon class="btn-icon" :class="{ spinning: loading }">
                        <Close v-if="loading" />
                        <Refresh v-else-if="isCurrentScopeLoaded" />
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
                    <span class="count-badge">{{ lines.length }}</span>
                </div>

                <div v-if="loading && lines.length === 0" class="state-msg">
                    正在加载「{{ areaScope.name }}」线路数据…
                </div>
                <div v-else-if="loadError" class="state-msg error">{{ loadError }}</div>
                <div v-else-if="lines.length === 0" class="state-msg">
                    {{ emptyStateText }}
                </div>

                <div v-else ref="listScrollbarRef" class="panel-scrollbar">
                    <div
                        v-for="line in lines"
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
    lines: BusLine[];
    activeId: string | null;
    loading: boolean;
    loadError: string;
    progress: LineLoadProgress;
    loadedScopeAdcode: string | null;
    hasQueriedCurrentScope: boolean;
}>();

const emit = defineEmits<{
    'go-up': [];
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

const isCurrentScopeLoaded = computed(
    () => props.loadedScopeAdcode === props.areaScope.adcode && props.lines.length > 0
);

const scopeSubtitle = computed(() => {
    if (props.areaLoading) return '正在加载下级行政区边界…';
    if (props.areaScope.level === 'district') return '已至区县末级，自动/一键查看本区线网';
    if (props.areaScope.level === 'country') return '点击地图省份下钻，或点击下方查询全国线路';
    return '点击右侧地图区域继续下钻，或直接查询本级';
});

const statusBadgeText = computed(() => {
    if (props.loading) {
        const { drawn, total } = props.progress;
        return total ? `已绘 ${drawn} / 共 ${total} 条` : '正在请求数据…';
    }
    if (isCurrentScopeLoaded.value) {
        return `已加载 ${props.lines.length} 条（正向去重）`;
    }
    if (props.hasQueriedCurrentScope && props.lines.length === 0) {
        return '该范围暂无入库线路';
    }
    if (props.areaScope.level === 'country' || props.areaScope.level === 'province') {
        return '数据量较大 · 按需分批绘制';
    }
    return '待加载当前区域线路';
});

const actionButtonText = computed(() => {
    if (props.loading) {
        return props.progress.total ? `停止加载 (${progressPercent.value}%)` : '停止加载';
    }
    if (isCurrentScopeLoaded.value) {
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
        return `「${props.areaScope.name}」暂未查到公交线路，可点击地图切换其它区域。`;
    }
    if (props.areaScope.level === 'district') {
        return '点击上方按钮加载本区线路，或在地图中选择其它区县。';
    }
    return '点击右侧地图区域逐级下钻，或直接点击上方按钮加载当前层级的所有线路。';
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
