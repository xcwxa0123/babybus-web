<template>
    <div class="map-wrapper">
        <!-- 左：区域导览 + 单按钮/多选线路查询侧栏 -->
        <MapSidebar
            ref="sidebarRef"
            :area-scope="areaScope"
            :area-trail="areaTrail"
            :area-loading="areaLoading"
            :area-locked="lineDisplayActive"
            :area-children-count="areaChildrenCount"
            :multi-select="multiSelect"
            :selected-areas="selectedAreas"
            :lines="lines"
            :display-lines="sidebarLines"
            :nearby-filter-active="nearbyFilterEnabled"
            :active-id="activeId"
            :loading="lineLoading"
            :load-error="lineLoadError"
            :progress="lineProgress"
            :loaded-query-key="loadedQueryKey"
            :current-query-key="currentQueryKey"
            :has-queried-current-scope="hasQueriedCurrentScope"
            @go-up="goUpArea"
            @update:multi-select="setMultiSelect"
            @remove-selected-area="removeSelectedArea"
            @clear-selected-areas="clearSelectedAreas"
            @query-or-stop="handleQueryOrStop"
            @select-line="doSelect"
            @preview-line="previewLine"
            @unpreview-line="unpreviewLine"
        />

        <!-- 右：地图主画布 -->
        <div class="map-main" :class="{ 'is-satellite': isSatellite }">
            <div ref="mapRef" class="map"></div>

            <section class="nearby-panel" @pointerdown.stop @click.stop @wheel.stop>
                <div class="nearby-panel-heading">
                    <span class="nearby-kicker">NEARBY TRANSIT</span>
                    <button
                        type="button"
                        class="nearby-switch"
                        :class="{ 'is-on': nearbyFilterEnabled }"
                        :disabled="!nearbyCenter || !hasNearbySource || lineLoading"
                        :aria-pressed="nearbyFilterEnabled"
                        @click="toggleNearbyFilter"
                    >
                        <span class="nearby-switch-track"><i></i></span>
                        <span>{{ nearbyFilterEnabled ? '筛选中' : '范围筛选' }}</span>
                    </button>
                </div>
                <label class="nearby-slider-label" for="nearby-radius">
                    <span>搜索半径</span>
                    <span>{{ nearbyRadius }} 公里</span>
                </label>
                <input
                    id="nearby-radius"
                    class="nearby-slider"
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    :value="nearbyRadius"
                    :disabled="!nearbyCenter"
                    :style="{ '--range-progress': `${((nearbyRadius - 1) / 4) * 100}%` }"
                    aria-label="附近公交搜索半径，1 到 5 公里"
                    @input="changeNearbyRadius"
                />
                <div class="nearby-range-ends"><span>1 km</span><span>5 km</span></div>

                <div class="nearby-results-head">
                    <span>{{ nearbyCenter ? (hasNearbySource ? (nearbyFilterEnabled ? '范围内公交' : '已选中心点') : '先查询线路数据') : '点击地图选择中心点' }}</span>
                    <span v-if="nearbyCenter && hasNearbySource && nearbyFilterEnabled" class="nearby-result-count">
                        {{ nearbyResults.stopCount }} 站 · {{ nearbyResults.lineCount }} 线
                    </span>
                </div>
                <div v-if="nearbyCenter && hasNearbySource && nearbyFilterEnabled" class="nearby-results-scroll">
                    <div v-if="nearbyResults.lines.length" class="nearby-line-list">
                        <button
                            v-for="line in nearbyResults.lines.slice(0, 8)"
                            :key="line.id"
                            type="button"
                            class="nearby-line-row"
                            @click="doSelect(line.id)"
                        >
                            <span class="nearby-line-name" :title="line.name">{{ line.name }}</span>
                            <span class="nearby-line-stops">{{ line.nearbyStopCount }} 站</span>
                        </button>
                        <div v-if="nearbyResults.lineCount > 8" class="nearby-more">
                            另有 {{ nearbyResults.lineCount - 8 }} 条线路
                        </div>
                    </div>
                    <div v-else class="nearby-empty">这个范围内暂时没有收录公交线路</div>

                    <div v-if="nearbyResults.stations.length" class="nearby-station-list">
                        <div class="nearby-subhead">最近站点</div>
                        <div v-for="station in nearbyResults.stations.slice(0, 4)" :key="station.id" class="nearby-station-row">
                            <span>{{ station.name }}</span>
                            <span>{{ station.distanceKm.toFixed(2) }} km</span>
                        </div>
                    </div>
                </div>
                <div v-else-if="nearbyCenter" class="nearby-no-source">
                    {{ hasNearbySource ? '开启范围筛选后，仅显示圆内站点及经过线路。' : '附近筛选使用当前已加载线路的站点。请先在左侧加载线路，再选择地图位置。' }}
                </div>
            </section>

            <!-- 顶部浮层栏：居中区域面包屑 + 右上角底图切换（网格自适应，避免窄屏碰撞） -->
            <div class="map-top-hud">
                <div class="area-bar">
                    <div class="area-trail">
                        <template v-for="(t, i) in areaTrail" :key="t.adcode + '-' + i">
                            <span v-if="i" class="area-sep">›</span>
                            <span
                                class="area-crumb"
                                :class="{ current: i === areaTrail.length - 1 }"
                                :title="t.name"
                                @click="goToArea(i)"
                            >
                                {{ t.name }}
                            </span>
                        </template>
                    </div>
                    <span class="area-hover">{{ areaHint }}</span>
                </div>

                <!-- 底图切换：矢量 / 卫星混合 -->
                <div
                    class="layer-toggle"
                    :class="{ 'is-satellite': isSatellite }"
                    role="group"
                    aria-label="底图切换"
                >
                    <span class="layer-thumb" aria-hidden="true"></span>
                    <button
                        type="button"
                        class="layer-option"
                        :class="{ active: !isSatellite }"
                        :aria-pressed="!isSatellite"
                        @click="setSatellite(false)"
                    >
                        <span class="layer-swatch swatch-vector" aria-hidden="true">
                            <svg viewBox="0 0 18 18" fill="none">
                                <rect width="18" height="18" rx="4" fill="#FAF6EC" />
                                <path d="M0 11.5L18 6.5" stroke="#DFD4BE" stroke-width="2.2" />
                                <path d="M6.5 0L11 18" stroke="#E8DFCD" stroke-width="1.8" />
                                <path d="M2.5 14C6 12.5 9.5 6.5 15.5 4" stroke="#4A90C4" stroke-width="1.8" stroke-linecap="round" />
                                <circle cx="15.2" cy="4.2" r="1.5" fill="#4A90C4" />
                            </svg>
                        </span>
                        <span>矢量</span>
                    </button>
                    <button
                        type="button"
                        class="layer-option"
                        :class="{ active: isSatellite }"
                        :aria-pressed="isSatellite"
                        @click="setSatellite(true)"
                    >
                        <span class="layer-swatch swatch-satellite" aria-hidden="true">
                            <svg viewBox="0 0 18 18" fill="none">
                                <defs>
                                    <linearGradient id="satGrad" x1="0" y1="0" x2="18" y2="18" gradientUnits="userSpaceOnUse">
                                        <stop offset="0" stop-color="#223A30" />
                                        <stop offset="0.55" stop-color="#355243" />
                                        <stop offset="1" stop-color="#1E302B" />
                                    </linearGradient>
                                </defs>
                                <rect width="18" height="18" rx="4" fill="url(#satGrad)" />
                                <path d="M1 4.5C5 3 8 7.5 13 5.5C15 4.7 16.5 3.5 17.5 2.5" stroke="#5E7E67" stroke-width="2" stroke-linecap="round" opacity="0.7" />
                                <path d="M0 12.5L18 8" stroke="#E9D8B0" stroke-width="1.2" stroke-opacity="0.75" />
                                <path d="M7.5 0L10.5 18" stroke="#E9D8B0" stroke-width="1" stroke-opacity="0.55" />
                            </svg>
                        </span>
                        <span>卫星</span>
                    </button>
                </div>
            </div>

            <!-- 点击命中多条线路时的候选弹窗 -->
            <CandidatePopup
                :visible="candidatePopup.visible"
                :x="candidatePopup.x"
                :y="candidatePopup.y"
                :lines="candidatePopup.lines"
                :active-id="activeId"
                @hover="hoverCandidate"
                @leave="unpreviewLine"
                @select="confirmCandidate"
            />

            <!-- 底部选中线路详情抽屉 -->
            <LineDetailBar
                :line="currentDisplay"
                :has-opposite="!!detailOpposite"
                :is-reverse="isReverse"
                :collapsed="bottombarCollapsed"
                @update:collapsed="bottombarCollapsed = $event"
                @toggle-reverse="toggleReverse"
                @focus-stop="focusStop"
                @close="clearSelection"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import CandidatePopup from './map/CandidatePopup.vue';
import LineDetailBar from './map/LineDetailBar.vue';
import MapSidebar from './map/MapSidebar.vue';
import type {
    AreaLevel,
    AreaScope,
    BusLine,
    BusStop,
    LineCandidate,
    LineLoadProgress,
} from '~/types/map';

// 注意：@amap/amap-jsapi-loader **不能**在模块顶层 import ——
// 它的 CJS 版在 import 时就会去读 window，服务端一加载整个页面 500
// （实测报错 "window is not defined"，栈顶就在这个包的第 6 行）。
// 所以挪到 initMap 里动态加载，并用 import.meta.client 挡一下。

interface LineLayer {
    polyline: any;
    path: number[][];
    stationOverlays: any[];
    segmentOverlays: any[];
}

interface NearbyUiSnapshot {
    activeId: string | null;
    detailLine: BusLine | null;
    detailOpposite: BusLine | null;
    isReverse: boolean;
    currentDisplay: BusLine | null;
    bottombarCollapsed: boolean;
}

defineProps<{
    keyword?: string;
}>();

const mapRef = ref<HTMLDivElement | null>(null);
const sidebarRef = ref<InstanceType<typeof MapSidebar> | null>(null);
const config = useRuntimeConfig();
let pickedPlaceMarker: any = null;
let pickedPlaceCircle: any = null;
const nearbyFilterEnabled = ref(false);
let lastHotspotAt = 0;

// ── 线路数据与选中状态 ──
const lines = shallowRef<BusLine[]>([]);
const nearbyRadius = ref(3);
const nearbyCenter = ref<{ lng: number; lat: number } | null>(null);
const hasNearbySource = computed(() => lines.value.some((line) => (line.busstops?.length ?? 0) > 0));
const nearbyResults = computed(() => {
    const center = nearbyCenter.value;
    if (!center) return { stopCount: 0, lineCount: 0, stations: [], lines: [] };

    const stationDistances = new Map<string, { id: string; name: string; distanceKm: number; lng: number; lat: number }>();
    for (const line of lines.value) {
        for (const stop of line.busstops || []) {
            const id = String(stop.id ?? '');
            if (!id || stationDistances.has(id)) continue;
            const position = parseLocation(stop.location);
            if (!position) continue;
            const distanceKm = haversineMeters(center.lng, center.lat, position[0], position[1]) / 1000;
            if (distanceKm <= nearbyRadius.value) {
                stationDistances.set(id, { id, name: stop.name, distanceKm, lng: position[0], lat: position[1] });
            }
        }
    }

    const nearbyIds = new Set(stationDistances.keys());
    const matchedLines = lines.value
        .map((line) => ({
            id: line.id,
            name: line.name,
            nearbyStopCount: new Set((line.busstops || [])
                .map((stop) => String(stop.id ?? ''))
                .filter((id) => nearbyIds.has(id))).size,
        }))
        .filter((line) => line.nearbyStopCount > 0)
        .sort((a, b) => b.nearbyStopCount - a.nearbyStopCount || a.name.localeCompare(b.name, 'zh-CN'));

    return {
        stopCount: stationDistances.size,
        lineCount: matchedLines.length,
        stations: [...stationDistances.values()].sort((a, b) => a.distanceKm - b.distanceKm),
        lines: matchedLines,
    };
});
const sidebarLines = computed(() => {
    if (!nearbyFilterEnabled.value) return lines.value;
    const ids = new Set(nearbyResults.value.lines.map((line) => line.id));
    return lines.value.filter((line) => ids.has(line.id));
});
const activeId = ref<string | null>(null);
const bottombarCollapsed = ref(true);
const detailLine = ref<BusLine | null>(null);
const detailOpposite = ref<BusLine | null>(null);
const isReverse = ref(false);
const currentDisplay = ref<BusLine | null>(null);

const candidatePopup = ref<{
    visible: boolean;
    x: number;
    y: number;
    lines: LineCandidate[];
}>({ visible: false, x: 0, y: 0, lines: [] });

// ── 线路配色与样式常量 ──
const PALETTE: [string, string][] = [
    ['#4a90c4', '#62cfe0'], // 天蓝 → 水色
    ['#e0607e', '#f6a77e'], // 玫瑰 → 蜜桃
    ['#5f7fd8', '#a287ea'], // 靛蓝 → 薰衣草
    ['#2fae94', '#8fdc8f'], // 青绿 → 薄荷
    ['#ee8444', '#f6c35a'], // 珊瑚橙 → 琥珀
    ['#a85cc6', '#f07fbd'], // 紫 → 粉
    ['#3f9a68', '#bcd45c'], // 森绿 → 青柠
    ['#d6504f', '#f0916f'], // 绯红 → 鲑鱼粉
    ['#3a78bd', '#4fc6c6'], // 海蓝 → 青
    ['#8467cf', '#55a0e6'], // 紫罗兰 → 晴空蓝
    ['#c27c30', '#e8be62'], // 赭石 → 金
    ['#cc4b88', '#ee8f84'], // 品红 → 珊瑚粉
];

const STYLE = {
    default: { strokeWeight: 5, strokeOpacity: 0.68, zIndex: 10, isOutline: true },
    preview: { strokeWeight: 7, strokeOpacity: 0.96, zIndex: 50, isOutline: true },
    active: { strokeWeight: 16, strokeOpacity: 0.24, zIndex: 100, isOutline: false },
    dimmed: { strokeWeight: 3, strokeOpacity: 0.1, zIndex: 10, isOutline: false },
};

const AREA_STYLE = {
    default: {
        fillColor: '#aeb9a4', // 鼠尾草灰绿：默认未选中
        fillOpacity: 0.13,
        strokeColor: '#9b907d',
        strokeOpacity: 0.72,
        strokeWeight: 1,
        zIndex: 2,
    },
    hover: {
        fillColor: '#d7bd83', // 淡赭金：悬停高亮
        fillOpacity: 0.28,
        strokeColor: '#a87535',
        strokeOpacity: 0.9,
        strokeWeight: 2,
        zIndex: 3,
    },
    selected: {
        fillColor: '#4a90c4', // 晴空蓝：多选已选中
        fillOpacity: 0.24,
        strokeColor: '#2d6fa3',
        strokeOpacity: 0.92,
        strokeWeight: 2,
        zIndex: 4,
    },
    selectedHover: {
        fillColor: '#4a90c4',
        fillOpacity: 0.34,
        strokeColor: '#215985',
        strokeOpacity: 1,
        strokeWeight: 2.5,
        zIndex: 5,
    },
};

const GRADIENT_STEPS = 28;
const STOP_NEAR_DISTANCE = 200;
const RING_LIMIT = 80;

let map: any = null;
let AMap: any = null;
let satelliteLayer: any = null;
let roadNetLayer: any = null;
const isSatellite = ref(false);
let lineLayers: Record<string, LineLayer> = {};
const linesById = new Map<string, BusLine>();
type IndexedStop = { lng: number; lat: number; stopId: string };
const stopGrid = new Map<string, Map<string, IndexedStop>>();
const stopLinesById = new Map<string, Map<string, LineCandidate>>();
let unfilteredLineLayers: Record<string, LineLayer> | null = null;
let nearbyUiSnapshot: NearbyUiSnapshot | null = null;
let nearbyStopOverlays: any[] = [];

// ── 几何与颜色工具 ──
function lerpHex(a: string, b: string, t: number): string {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const ch = (shift: number) => {
        const x = (pa >> shift) & 255;
        const y = (pb >> shift) & 255;
        return Math.round(x + (y - x) * t);
    };
    return '#' + [16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('');
}

function parsePolyline(polylineStr: string): number[][][] {
    if (!polylineStr) return [];
    return polylineStr
        .split('|')
        .filter((block) => block !== '')
        .map((block) =>
            block
                .split(';')
                .filter((point) => point !== '')
                .map((point) => {
                    const [lng, lat] = point.split(',').map(Number);
                    return [lng ?? 0, lat ?? 0];
                })
        );
}

function parseLocation(loc: string): [number, number] | null {
    if (!loc) return null;
    const [lng, lat] = loc.split(',').map(Number);
    if (Number.isNaN(lng) || Number.isNaN(lat)) return null;
    return [lng!, lat!];
}

function geoDistance(lng1: number, lat1: number, lng2: number, lat2: number): number {
    const dLng = (lng1 - lng2) * 88600;
    const dLat = (lat1 - lat2) * 111000;
    return Math.sqrt(dLng * dLng + dLat * dLat);
}

function haversineMeters(lng1: number, lat1: number, lng2: number, lat2: number): number {
    const radians = (degrees: number) => (degrees * Math.PI) / 180;
    const dLat = radians(lat2 - lat1);
    const dLng = radians(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── 线路 / 站点覆盖物管理 ──
function removeGradient(busId: string) {
    const layer = lineLayers[busId];
    if (layer?.segmentOverlays.length) {
        layer.segmentOverlays.forEach((o) => map?.remove(o));
        layer.segmentOverlays = [];
    }
}

function removeStations(busId: string) {
    removeGradient(busId);
    const layer = lineLayers[busId];
    if (layer?.stationOverlays.length) {
        layer.stationOverlays.forEach((o) => map?.remove(o));
        layer.stationOverlays = [];
    }
}

function addStations(busId: string, color: string) {
    const line = linesById.get(busId);
    const layer = lineLayers[busId];
    if (!line || !layer || !map) return;
    removeStations(busId);

    const overlays: any[] = [];
    (line.busstops || []).forEach((stop) => {
        const pos = parseLocation(stop.location);
        if (!pos) return;

        const circle = new AMap.CircleMarker({
            center: pos,
            radius: 4,
            strokeColor: color,
            strokeWeight: 1.5,
            strokeOpacity: 1,
            fillColor: '#fffef9',
            fillOpacity: 0.96,
            zIndex: 200,
        });
        overlays.push(circle);
    });

    layer.stationOverlays = overlays;
    if (overlays.length) map.add(overlays);
}

function addGradient(busId: string) {
    const line = linesById.get(busId);
    const layer = lineLayers[busId];
    if (!line || !layer || !line.color || !map) return;
    removeGradient(busId);

    const path = layer.path;
    if (path.length < 2) return;
    const c1 = line.color;
    const c2 = line.color2 || line.color;

    const cum: number[] = [0];
    for (let i = 1; i < path.length; i++) {
        const p = path[i - 1]!;
        const q = path[i]!;
        cum.push(cum[i - 1]! + geoDistance(p[0]!, p[1]!, q[0]!, q[1]!));
    }
    const total = cum[cum.length - 1]! || 1;
    const steps = Math.min(GRADIENT_STEPS, path.length - 1);

    const overlays: any[] = [];
    let start = 0;
    for (let k = 0; k < steps; k++) {
        let end = start + 1;
        if (k === steps - 1) {
            end = path.length - 1;
        } else {
            const target = ((k + 1) / steps) * total;
            while (end < path.length - 1 && cum[end]! < target) end++;
        }
        if (end <= start) continue;
        overlays.push(
            new AMap.Polyline({
                path: path.slice(start, end + 1),
                strokeColor: lerpHex(c1, c2, (k + 0.5) / steps),
                strokeWeight: 7,
                strokeOpacity: 1,
                lineJoin: 'round',
                lineCap: 'round',
                clickable: false,
                zIndex: 101,
            })
        );
        start = end;
    }

    layer.segmentOverlays = overlays;
    if (overlays.length) map.add(overlays);
}

function applyStyle(busId: string, style: Record<string, any>) {
    lineLayers[busId]?.polyline?.setOptions(style);
}

function dimOthers(exceptId: string | null, previewIds: Set<string> = new Set()) {
    Object.keys(lineLayers).forEach((id) => {
        if (id === exceptId || previewIds.has(id)) return;
        applyStyle(id, STYLE.dimmed);
    });
}

function restoreAllLines() {
    Object.keys(lineLayers).forEach((id) => applyStyle(id, STYLE.default));
}

function previewLine(busId: string) {
    if (activeId.value === busId) return;
    applyStyle(busId, STYLE.preview);
    dimOthers(activeId.value, new Set([busId]));
}

function unpreviewLine(busId: string) {
    if (activeId.value === busId) return;
    applyStyle(busId, STYLE.default);
    if (activeId.value) dimOthers(activeId.value);
    else restoreAllLines();
}

function clearSelection() {
    candidatePopup.value.visible = false;
    if (activeId.value) {
        removeStations(activeId.value);
        activeId.value = null;
        restoreAllLines();
    }
    detailLine.value = null;
    detailOpposite.value = null;
    currentDisplay.value = null;
    isReverse.value = false;
    bottombarCollapsed.value = true;
}

function doSelect(busId: string) {
    if (candidatePopup.value.visible) candidatePopup.value.visible = false;
    if (activeId.value === busId) {
        clearSelection();
        return;
    }
    selectById(busId);
}

function highlightLine(busId: string) {
    if (activeId.value) removeStations(activeId.value);

    if (!lineLayers[busId]) {
        const line = linesById.get(busId);
        if (line) renderLine(line, line.color!);
    }

    activeId.value = busId;
    restoreAllLines();
    applyStyle(busId, STYLE.active);
    dimOthers(busId);

    const line = linesById.get(busId);
    if (line?.color && !nearbyFilterEnabled.value) addStations(busId, line.color);
    addGradient(busId);

    const layer = lineLayers[busId];
    if (layer?.polyline && map && !nearbyFilterEnabled.value) {
        map.setFitView(layer.polyline, false, [60, 60, 220, 60]);
    }
}

function selectById(busId: string) {
    highlightLine(busId);

    const line = linesById.get(busId);
    detailLine.value = line ?? null;
    detailOpposite.value = line?.direc && line.direc !== line.id ? linesById.get(line.direc) ?? null : null;
    isReverse.value = false;
    currentDisplay.value = line ?? null;
    bottombarCollapsed.value = true;

    setTimeout(() => sidebarRef.value?.scrollToLine(busId), 260);
}

function toggleReverse() {
    if (!detailOpposite.value) {
        ElMessage.info('该线路暂无反向线路');
        return;
    }
    isReverse.value = !isReverse.value;
    const targetId = isReverse.value ? detailOpposite.value.id : detailLine.value!.id;
    highlightLine(targetId);
    currentDisplay.value = isReverse.value ? detailOpposite.value : detailLine.value;
}

function focusStop(stop: BusStop) {
    const pos = parseLocation(stop.location);
    if (!pos || !map) return;
    const targetZoom = Math.max(map.getZoom() || 14, 15);
    map.setZoomAndCenter(targetZoom, pos);
}

// ── 地图点击命中 & 站点反查 ──
let lastLineClickAt = 0;

function indexStops(source: BusLine[]) {
    for (const line of source) {
        for (const stop of line.busstops || []) {
            const pos = parseLocation(stop.location);
            if (!pos) continue;
            const [lng, lat] = pos;
            const cellX = Math.floor((lng * 88600) / STOP_NEAR_DISTANCE);
            const cellY = Math.floor((lat * 111000) / STOP_NEAR_DISTANCE);
            const cellKey = `${cellX}:${cellY}`;
            const stopId = String(stop.id ?? '');
            const stopKey = `${stopId}:${lng},${lat}`;

            let cell = stopGrid.get(cellKey);
            if (!cell) stopGrid.set(cellKey, (cell = new Map()));
            if (!cell.get(stopKey)) cell.set(stopKey, { lng, lat, stopId });

            if (!stopId) continue;
            let lineGroup = stopLinesById.get(stopId);
            if (!lineGroup) stopLinesById.set(stopId, (lineGroup = new Map()));
            lineGroup.set(line.id, {
                id: line.id,
                name: line.name,
                color: line.color ?? '#999',
                color2: line.color2,
            });
        }
    }
}

function findLinesNearBy(lnglat: any): LineCandidate[] {
    const clng = lnglat.getLng();
    const clat = lnglat.getLat();
    const cellX = Math.floor((clng * 88600) / STOP_NEAR_DISTANCE);
    const cellY = Math.floor((clat * 111000) / STOP_NEAR_DISTANCE);
    const lineMap = new Map<string, LineCandidate>();
    const nearStopIds = new Set<string>();
    const allowedLineIds = nearbyFilterEnabled.value
        ? new Set(nearbyResults.value.lines.map((line) => line.id))
        : null;

    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
            const cell = stopGrid.get(`${cellX + dx}:${cellY + dy}`);
            if (!cell) continue;
            for (const stop of cell.values()) {
                if (stop.stopId && geoDistance(clng, clat, stop.lng, stop.lat) <= STOP_NEAR_DISTANCE) {
                    nearStopIds.add(stop.stopId);
                }
            }
        }
    }
    for (const stopId of nearStopIds) {
        stopLinesById.get(stopId)?.forEach((line, id) => {
            if (!allowedLineIds || allowedLineIds.has(id)) lineMap.set(id, line);
        });
    }
    return Array.from(lineMap.values());
}

function handleLineClick(busId: string, lnglat: any, e: any) {
    lastLineClickAt = Date.now();
    candidatePopup.value.visible = false;

    const nearLines = findLinesNearBy(lnglat);
    if (nearLines.length <= 1) {
        doSelect(busId);
        return;
    }

    const size = map?.getSize?.() || { width: 1000, height: 700 };
    const rawX = (e.pixel?.x ?? 0) + 12;
    const rawY = (e.pixel?.y ?? 0) + 12;

    candidatePopup.value = {
        visible: true,
        x: Math.max(12, Math.min(rawX, (size.width ?? 1000) - 232)),
        y: Math.max(12, Math.min(rawY, (size.height ?? 700) - 272)),
        lines: nearLines,
    };
}

function onMapClick(event: any) {
    if (Date.now() - lastLineClickAt < 200 || Date.now() - lastHotspotAt < 80) return;
    if (Date.now() - lastAreaClickAt < 200) return;
    const lng = Number(event?.lnglat?.getLng?.() ?? event?.lnglat?.lng);
    const lat = Number(event?.lnglat?.getLat?.() ?? event?.lnglat?.lat);
    if (Number.isFinite(lng) && Number.isFinite(lat)) {
        showPickedPlace(lng, lat);
        console.info('[地图选点] 坐标（经度, 纬度）:', [lng, lat]);
    }
    clearSelection();
}

function onHotspotClick(event: any) {
    lastHotspotAt = Date.now();
    if (Date.now() - lastLineClickAt < 200 || Date.now() - lastAreaClickAt < 200) return;
    const lng = Number(event?.lnglat?.getLng?.() ?? event?.lnglat?.lng);
    const lat = Number(event?.lnglat?.getLat?.() ?? event?.lnglat?.lat);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
    showPickedPlace(lng, lat);
    console.info('[地图地点热点]', {
        name: event?.name,
        id: event?.id,
        type: event?.type,
        coordinate: [lng, lat],
    });
    clearSelection();
}

function showPickedPlace(lng: number, lat: number) {
    if (!map || !AMap) return;
    nearbyCenter.value = { lng, lat };
    if (!pickedPlaceMarker) {
        pickedPlaceMarker = new AMap.Marker({
            position: [lng, lat],
            content: '<div class="picked-place-anchor" aria-hidden="true"><span class="anchor-ring"></span><span class="anchor-core"></span></div>',
            offset: new AMap.Pixel(-15, -15),
            zIndex: 200,
            clickable: false,
        });
        map.add(pickedPlaceMarker);
    } else {
        pickedPlaceMarker.setPosition([lng, lat]);
    }

    if (!pickedPlaceCircle) {
        pickedPlaceCircle = new AMap.Circle({
            center: [lng, lat],
            radius: nearbyRadius.value * 1000,
            strokeColor: '#a9701f',
            strokeOpacity: 0.82,
            strokeWeight: 1.5,
            strokeStyle: 'dashed',
            fillColor: '#d7b77e',
            fillOpacity: 0.13,
            zIndex: 60,
            clickable: false,
        });
    } else {
        pickedPlaceCircle.setCenter([lng, lat]);
        pickedPlaceCircle.setRadius(nearbyRadius.value * 1000);
    }
    if (nearbyFilterEnabled.value) refreshNearbyViewLayers();
}

function changeNearbyRadius(event: Event) {
    nearbyRadius.value = Number((event.target as HTMLInputElement).value);
    pickedPlaceCircle?.setRadius(nearbyRadius.value * 1000);
    if (nearbyFilterEnabled.value) refreshNearbyViewLayers();
}

function hoverCandidate(busId: string) {
    if (activeId.value === busId) return;
    restoreAllLines();
    applyStyle(busId, STYLE.preview);
    dimOthers(busId);
}

function confirmCandidate(busId: string) {
    doSelect(busId);
}

function createLinePolyline(line: BusLine, color: string) {
    const segments = parsePolyline(line.polyline);
    const path = segments[0] || [];
    const polyline = new AMap.Polyline({
        path,
        strokeColor: color,
        lineJoin: 'round',
        lineCap: 'round',
        strokeStyle: 'solid',
        outlineColor: '#fffaf0',
        borderWeight: 1,
        cursor: 'pointer',
        ...STYLE.default,
    });
    polyline.on('click', (e: any) => {
        const lnglat = e.lnglat || e.originEvent?.lnglat;
        if (lnglat) handleLineClick(line.id, lnglat, e);
    });
    return { polyline, path };
}

function renderLine(line: BusLine, color: string) {
    if (!map) return;
    const { polyline, path } = createLinePolyline(line, color);
    map.add(polyline);
    lineLayers[line.id] = { polyline, path, stationOverlays: [], segmentOverlays: [] };
}

function renderLineBatch(batch: BusLine[]) {
    if (!map) return;
    const overlays: any[] = [];
    for (const line of batch) {
        if (lineLayers[line.id]) continue;
        const { polyline, path } = createLinePolyline(line, line.color!);
        lineLayers[line.id] = { polyline, path, stationOverlays: [], segmentOverlays: [] };
        overlays.push(polyline);
    }
    if (overlays.length) map.add(overlays);
}

function layerOverlays(layers: Record<string, LineLayer>): any[] {
    return Object.values(layers).flatMap((layer) => [
        ...(layer.polyline ? [layer.polyline] : []),
        ...layer.stationOverlays,
        ...layer.segmentOverlays,
    ]);
}

function removeNearbyViewLayers() {
    const overlays = layerOverlays(lineLayers);
    if (overlays.length) map?.remove(overlays);
    lineLayers = {};
    if (nearbyStopOverlays.length) map?.remove(nearbyStopOverlays);
    nearbyStopOverlays = [];
}

function refreshNearbyViewLayers() {
    if (!map || !nearbyFilterEnabled.value) return;
    removeNearbyViewLayers();

    const nearbyLineIds = new Set(nearbyResults.value.lines.map((line) => line.id));
    const filteredLines = lines.value.filter((line) => nearbyLineIds.has(line.id));
    renderLineBatch(filteredLines);

    nearbyStopOverlays = nearbyResults.value.stations.map((stop) => new AMap.CircleMarker({
        center: [stop.lng, stop.lat],
        radius: 4,
        strokeColor: '#fffaf0',
        strokeWeight: 1.5,
        strokeOpacity: 1,
        fillColor: '#3e8178',
        fillOpacity: 0.94,
        zIndex: 150,
        clickable: false,
    }));
    if (nearbyStopOverlays.length) map.add(nearbyStopOverlays);

    if (activeId.value && !nearbyLineIds.has(activeId.value)) {
        activeId.value = null;
        detailLine.value = null;
        detailOpposite.value = null;
        currentDisplay.value = null;
        isReverse.value = false;
        bottombarCollapsed.value = true;
    } else if (activeId.value) {
        applyStyle(activeId.value, STYLE.active);
        dimOthers(activeId.value);
        addGradient(activeId.value);
    }
}

function toggleNearbyFilter() {
    if (!nearbyFilterEnabled.value) {
        if (!map || !nearbyCenter.value || !hasNearbySource.value) return;
        nearbyUiSnapshot = {
            activeId: activeId.value,
            detailLine: detailLine.value,
            detailOpposite: detailOpposite.value,
            isReverse: isReverse.value,
            currentDisplay: currentDisplay.value,
            bottombarCollapsed: bottombarCollapsed.value,
        };
        unfilteredLineLayers = lineLayers;
        const originalOverlays = layerOverlays(unfilteredLineLayers);
        if (originalOverlays.length) map.remove(originalOverlays);
        lineLayers = {};
        nearbyFilterEnabled.value = true;
        if (pickedPlaceCircle) map.add(pickedPlaceCircle);
        activeId.value = null;
        detailLine.value = null;
        detailOpposite.value = null;
        currentDisplay.value = null;
        isReverse.value = false;
        bottombarCollapsed.value = true;
        refreshNearbyViewLayers();
        return;
    }

    removeNearbyViewLayers();
    nearbyFilterEnabled.value = false;
    if (pickedPlaceCircle) map?.remove(pickedPlaceCircle);
    lineLayers = unfilteredLineLayers || {};
    const originalOverlays = layerOverlays(lineLayers);
    if (originalOverlays.length) map?.add(originalOverlays);
    if (nearbyUiSnapshot) {
        activeId.value = nearbyUiSnapshot.activeId;
        detailLine.value = nearbyUiSnapshot.detailLine;
        detailOpposite.value = nearbyUiSnapshot.detailOpposite;
        isReverse.value = nearbyUiSnapshot.isReverse;
        currentDisplay.value = nearbyUiSnapshot.currentDisplay;
        bottombarCollapsed.value = nearbyUiSnapshot.bottombarCollapsed;
    }
    unfilteredLineLayers = null;
    nearbyUiSnapshot = null;
}

function clearMapLayers() {
    if (nearbyFilterEnabled.value) toggleNearbyFilter();
    const overlays: any[] = [];
    Object.values(lineLayers).forEach((layer) => {
        if (layer.polyline) overlays.push(layer.polyline);
        overlays.push(...layer.stationOverlays, ...layer.segmentOverlays);
    });
    if (overlays.length) map?.remove(overlays);
    lineLayers = {};
    linesById.clear();
    stopGrid.clear();
    stopLinesById.clear();
    lines.value = [];
    clearSelection();
}

function appendVisibleLines(target: BusLine[], known: Map<string, BusLine>, batch: BusLine[]): BusLine[] {
    const added: BusLine[] = [];
    for (const line of batch) {
        if (line.direc && known.has(line.direc) && known.get(line.direc)?.direc === line.id) continue;
        target.push(line);
        added.push(line);
        known.set(line.id, line);
    }
    return added;
}

// ── 多选区域状态 ──
const multiSelect = ref(false);
const selectedAreas = ref<AreaScope[]>([]);
const selectedAdcodeSet = computed(() => new Set(selectedAreas.value.map((a) => a.adcode)));

function syncAreaGroupStyle(adcode: string) {
    const isSelected = multiSelect.value && selectedAdcodeSet.value.has(adcode);
    const isHovered = hoverCode === adcode;
    let style = AREA_STYLE.default;
    if (isSelected && isHovered) style = AREA_STYLE.selectedHover;
    else if (isSelected) style = AREA_STYLE.selected;
    else if (isHovered) style = AREA_STYLE.hover;

    for (const poly of areaGroups[adcode] || []) {
        poly.setOptions({ ...style, cursor: lineDisplayActive.value ? 'default' : 'pointer' });
    }
}

function syncAllAreaStyles() {
    for (const adcode of Object.keys(areaGroups)) {
        syncAreaGroupStyle(adcode);
    }
}

function setAreaDrillLocked(locked: boolean) {
    if (lineDisplayActive.value === locked) return;
    lineDisplayActive.value = locked;
    if (locked) {
        hoverCode = '';
        hoverArea.value = '';
    }
    syncAllAreaStyles();
}

function toggleSelectArea(area: AreaScope) {
    const idx = selectedAreas.value.findIndex((a) => a.adcode === area.adcode);
    if (idx >= 0) {
        selectedAreas.value = selectedAreas.value.filter((a) => a.adcode !== area.adcode);
    } else {
        selectedAreas.value = [...selectedAreas.value, area];
    }
    syncAreaGroupStyle(area.adcode);
}

function removeSelectedArea(adcode: string) {
    if (lineLoading.value || lineDisplayActive.value) return;
    selectedAreas.value = selectedAreas.value.filter((a) => a.adcode !== adcode);
    syncAreaGroupStyle(adcode);
}

function clearSelectedAreas() {
    if (lineLoading.value || lineDisplayActive.value) return;
    if (!selectedAreas.value.length) return;
    const prev = selectedAreas.value.map((a) => a.adcode);
    selectedAreas.value = [];
    prev.forEach(syncAreaGroupStyle);
}

function setMultiSelect(enabled: boolean) {
    if (lineLoading.value || lineDisplayActive.value) return;
    multiSelect.value = enabled;
    hasQueriedCurrentScope.value = false;
    if (!enabled) {
        clearSelectedAreas();
    } else {
        syncAllAreaStyles();
    }
}

// ── 统一线路加载管线（支持单区下钻 & 多区合并查询） ──
let lineLoadSeq = 0;
const lineLoading = ref(false);
const lineLoadError = ref('');
const lineProgress = ref<LineLoadProgress>({ loaded: 0, total: 0, drawn: 0 });
const loadedQueryKey = ref<string | null>(null);
const hasQueriedCurrentScope = ref(false);

const currentQueryKey = computed(() => {
    if (multiSelect.value) {
        if (!selectedAreas.value.length) return '';
        const sorted = selectedAreas.value.map((a) => a.adcode).sort().join(',');
        return `multi:${sorted}`;
    }
    return areaScope.value.adcode ? `single:${areaScope.value.adcode}` : '';
});

function stopLineLoad() {
    lineLoadSeq++;
    lineLoading.value = false;
    setAreaDrillLocked(false);
}

function clearAreaLines() {
    stopLineLoad();
    clearMapLayers();
    lineLoadError.value = '';
    lineProgress.value = { loaded: 0, total: 0, drawn: 0 };
    loadedQueryKey.value = null;
    hasQueriedCurrentScope.value = false;
    setAreaDrillLocked(false);
}

function epsilonForLevel(level: AreaLevel): number {
    switch (level) {
        case 'country':
            return 80;
        case 'province':
            return 50;
        case 'city':
            return 24;
        default:
            return 12;
    }
}

function coarsestLevel(levels: AreaLevel[]): AreaLevel {
    if (levels.includes('country')) return 'country';
    if (levels.includes('province')) return 'province';
    if (levels.includes('city')) return 'city';
    return 'district';
}

async function loadAreaLines(adcodes: string[], level: AreaLevel, queryKey: string) {
    if (!adcodes.length || !map) return;

    clearMapLayers();
    setAreaDrillLocked(true);
    const token = ++lineLoadSeq;
    lineLoading.value = true;
    lineLoadError.value = '';
    hasQueriedCurrentScope.value = true;
    loadedQueryKey.value = null;
    lineProgress.value = { loaded: 0, total: 0, drawn: 0 };

    const visibleLines: BusLine[] = [];
    const visibleById = new Map<string, BusLine>();
    const limit = level === 'country' || level === 'province' ? 150 : 100;
    const epsilon = epsilonForLevel(level);

    try {
        for (let offset = 0; ; offset += limit) {
            const res = await request('/api/buslines/byAreaAll', {
                query: { adcodes: adcodes.join(','), offset, limit, epsilon },
            });
            if (token !== lineLoadSeq || !map) return;
            if (res?.code !== 200) {
                lineLoadError.value = res?.msg || '区域线路加载失败，请稍后重试';
                setAreaDrillLocked(false);
                return;
            }
            if (!lineProgress.value.total) lineProgress.value.total = res.total ?? 0;

            const batch = (res.data ?? []).map((line: any, i: number) => {
                const [c1, c2] = PALETTE[(offset + i) % PALETTE.length]!;
                return { ...line, color: c1, color2: c2 } as BusLine;
            });
            const visibleBatch = appendVisibleLines(visibleLines, visibleById, batch);
            indexStops(visibleBatch);
            batch.forEach((line: BusLine) => linesById.set(line.id, line));

            renderLineBatch(visibleBatch);
            lines.value = visibleLines.slice();
            lineProgress.value.drawn = lines.value.length;
            lineProgress.value.loaded = offset + batch.length;

            if (res.done || !batch.length) {
                loadedQueryKey.value = queryKey;
                break;
            }
        }
        if (token === lineLoadSeq && loadedQueryKey.value === queryKey) setAreaDrillLocked(true);
    } catch (e) {
        if (token === lineLoadSeq) {
            lineLoadError.value = '线路数据加载失败，请稍后重试';
            setAreaDrillLocked(false);
            console.warn('[areaLayer] 区域线路加载失败：', e);
        }
    } finally {
        if (token === lineLoadSeq) lineLoading.value = false;
    }
}

async function handleQueryOrStop() {
    if (lineLoading.value) {
        stopLineLoad();
        return;
    }

    if (multiSelect.value) {
        if (!selectedAreas.value.length) return;
        const targetAdcodes = selectedAreas.value.map((a) => a.adcode);
        const level = coarsestLevel(selectedAreas.value.map((a) => a.level));
        if (level === 'country' || level === 'province') {
            const previewNames = selectedAreas.value
                .slice(0, 3)
                .map((a) => a.name)
                .join('、');
            const suffix = selectedAreas.value.length > 3 ? `等 ${selectedAreas.value.length} 个区域` : '';
            try {
                await ElMessageBox.confirm(
                    `将分批加载「${previewNames}」${suffix}的全部入库线路，数据量较大、渲染耗时较长（加载过程中可随时点击按钮停止），确定继续吗？`,
                    '多区域查询确认',
                    {
                        type: 'warning',
                        confirmButtonText: '开始加载',
                        cancelButtonText: '取消',
                        customClass: 'map-dialog',
                    }
                );
            } catch {
                return;
            }
        }
        await loadAreaLines(targetAdcodes, level, currentQueryKey.value);
        return;
    }

    const { adcode, name, level } = areaScope.value;
    if (!adcode) return;

    if (level === 'country' || level === 'province') {
        const scopeDesc = level === 'country' ? '全国所有城市' : `「${name}」全省`;
        try {
            await ElMessageBox.confirm(
                `将分批加载${scopeDesc}的全部入库线路，数据量较大、渲染耗时较长（加载过程中可随时点击按钮停止），确定继续吗？`,
                '查询确认',
                {
                    type: 'warning',
                    confirmButtonText: '开始加载',
                    cancelButtonText: '取消',
                    customClass: 'map-dialog',
                }
            );
        } catch {
            return;
        }
    }

    await loadAreaLines([String(adcode)], level, currentQueryKey.value);
}

// ── 区域图层：行政区块 + 悬停高亮 + 下钻 / 多选 ──
let areaOverlays: any[] = [];
const areaGroups: Record<string, any[]> = {};
let hoverCode = '';
let lastAreaClickAt = 0;
let areaSeq = 0;

const hoverArea = ref('');
const areaLoading = ref(false);
const areaChildrenCount = ref(0);
const areaScope = ref<AreaScope>({ adcode: '100000', name: '中华人民共和国', level: 'country' });
const areaTrail = ref<AreaScope[]>([{ adcode: '100000', name: '中华人民共和国', level: 'country' }]);
const lineDisplayActive = ref(false);

const areaHint = computed(() => {
    if (areaLoading.value) return '正在加载下级…';
    if (lineLoading.value) {
        const { loaded, total } = lineProgress.value;
        return total
            ? `正在加载线路 ${Math.min(100, Math.round((loaded / total) * 100))}%`
            : '正在加载线路…';
    }
    if (lineDisplayActive.value) return '线路展示已就绪 · 当前区域已锁定';
    if (hoverArea.value) {
        if (!multiSelect.value) return hoverArea.value;
        return selectedAdcodeSet.value.has(hoverCode)
            ? `${hoverArea.value} · 已选中（点击取消）`
            : `${hoverArea.value} · 点击选中`;
    }
    if (multiSelect.value) {
        return selectedAreas.value.length
            ? `多选模式 · 已选 ${selectedAreas.value.length} 个区域`
            : '多选模式 · 点击地图区块进行勾选';
    }
    if (areaScope.value.level === 'district') {
        const { drawn, total } = lineProgress.value;
        return total ? `已是最后一级 · 共 ${total} 条，渲染 ${drawn} 条` : '已是最后一级';
    }
    return '点击区域逐级下钻';
});

function flatRingToPath(ring: number[]): number[][] {
    const path: number[][] = [];
    for (let i = 0; i + 1 < ring.length; i += 2) path.push([ring[i]!, ring[i + 1]!]);
    return path;
}

function ringArea(ring: number[]): number {
    let sum = 0;
    const n = ring.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
        sum += ring[j * 2]! * ring[i * 2 + 1]! - ring[i * 2]! * ring[j * 2 + 1]!;
    }
    return Math.abs(sum / 2);
}

function setHoverArea(adcode: string, name: string) {
    if (lineDisplayActive.value) return;
    if (hoverCode === adcode) return;
    const prev = hoverCode;
    hoverCode = adcode;
    hoverArea.value = name;
    if (prev) syncAreaGroupStyle(prev);
    syncAreaGroupStyle(adcode);
}

function clearHoverArea(adcode: string) {
    if (hoverCode !== adcode) return;
    hoverCode = '';
    hoverArea.value = '';
    syncAreaGroupStyle(adcode);
}

function clearAreaLayer() {
    areaOverlays.forEach((o) => map?.remove(o));
    areaOverlays = [];
    Object.keys(areaGroups).forEach((k) => delete areaGroups[k]);
    areaChildrenCount.value = 0;
    hoverCode = '';
    hoverArea.value = '';
}

async function renderArea(adcode: string, precision: 'overview' | 'detail') {
    if (!map) return;
    const token = ++areaSeq;
    areaLoading.value = true;
    try {
        const res = await request('/api/citycodes/districts/childrenRings', {
            query: { adcode, precision },
        });
        if (token !== areaSeq || !map) return;
        if (res?.code !== 200) return;

        clearAreaLayer();
        selectedAreas.value = [];

        const scope = res.scope || {};
        areaScope.value = {
            adcode: String(scope.adcode ?? adcode),
            name: scope.name ?? '',
            level: scope.level ?? '',
        };
        if (Array.isArray(scope.ancestors) && scope.ancestors.length) {
            areaTrail.value = scope.ancestors;
        }

        const frameRings: number[][][] = (scope.rings || [])
            .map(flatRingToPath)
            .filter((p: number[][]) => p.length >= 2);
        if (frameRings.length) {
            frameRings.forEach((path: number[][]) => {
                const line = new AMap.Polyline({
                    path,
                    strokeColor: '#a98248',
                    strokeWeight: 1.5,
                    strokeOpacity: 0.78,
                    strokeStyle: 'dashed',
                    zIndex: 8,
                });
                map.add(line);
                areaOverlays.push(line);
            });
        }

        for (const item of res.data || []) {
            const rings: number[][] = (item.rings || [])
                .map((ring: number[]) => ({ ring, area: ringArea(ring) }))
                .sort((a: any, b: any) => b.area - a.area)
                .slice(0, RING_LIMIT)
                .map((entry: any) => entry.ring);

            const code = String(item.adcode);
            const group: any[] = [];
            for (const ring of rings) {
                const path = flatRingToPath(ring);
                if (path.length < 3) continue;
                const poly = new AMap.Polygon({
                    path,
                    ...AREA_STYLE.default,
                    cursor: lineDisplayActive.value ? 'default' : 'pointer',
                });
                poly.on('mouseover', () => setHoverArea(code, item.name));
                poly.on('mouseout', () => clearHoverArea(code));
                poly.on('click', () => {
                    lastAreaClickAt = Date.now();
                    if (lineDisplayActive.value) return;
                    if (multiSelect.value) {
                        toggleSelectArea({
                            adcode: code,
                            name: item.name,
                            level: item.level,
                        });
                        return;
                    }
                    renderArea(code, 'detail');
                });
                map.add(poly);
                group.push(poly);
            }
            if (group.length) {
                areaGroups[code] = group;
                areaOverlays.push(...group);
            }
        }
        areaChildrenCount.value = Object.keys(areaGroups).length;

        if (String(scope.adcode) === '100000') {
            map.setZoomAndCenter(5, [104.2, 35.8]);
        } else {
            const boxes = (res.data || []).map((item: any) => item.bbox).filter(Boolean);
            if (scope.bbox) boxes.push(scope.bbox);
            if (boxes.length) {
                let minLng = Infinity;
                let minLat = Infinity;
                let maxLng = -Infinity;
                let maxLat = -Infinity;
                for (const box of boxes) {
                    if (box[0] < minLng) minLng = box[0];
                    if (box[1] < minLat) minLat = box[1];
                    if (box[2] > maxLng) maxLng = box[2];
                    if (box[3] > maxLat) maxLat = box[3];
                }
                map.setBounds(new AMap.Bounds([minLng, minLat], [maxLng, maxLat]));
            }
        }

        if (String(scope.level) === 'district') {
            loadAreaLines([String(scope.adcode)], 'district', `single:${scope.adcode}`);
        } else {
            clearAreaLines();
        }
    } catch (e) {
        console.warn('[areaLayer] 区域块加载失败：', e);
    } finally {
        if (token === areaSeq) areaLoading.value = false;
    }
}

function goToArea(index: number) {
    if (index < 0 || index >= areaTrail.value.length) return;
    if (index === areaTrail.value.length - 1) return;
    const target = areaTrail.value[index];
    if (!target) return;
    renderArea(String(target.adcode), String(target.adcode) === '100000' ? 'overview' : 'detail');
}

function goUpArea() {
    if (areaTrail.value.length <= 1) return;
    goToArea(areaTrail.value.length - 2);
}

function applyBaseLayer() {
    if (!map || !satelliteLayer || !roadNetLayer) return;
    if (isSatellite.value) {
        map.addLayer(satelliteLayer);
        map.addLayer(roadNetLayer);
    } else {
        map.removeLayer(satelliteLayer);
        map.removeLayer(roadNetLayer);
    }
}

function setSatellite(on: boolean) {
    if (isSatellite.value === on) return;
    isSatellite.value = on;
    applyBaseLayer();
}

// ── 初始化与生命周期清理 ──
async function initMap() {
    if (!import.meta.client) return;

    // @ts-ignore
    window._AMapSecurityConfig = { securityJsCode: config.public.mapsc };

    const { default: AMapLoader } = await import('@amap/amap-jsapi-loader');
    AMap = await AMapLoader.load({
        key: config.public.mapscKey as string,
        version: '2.0',
    });

    map = new AMap.Map(mapRef.value!, {
        zoom: 5,
        center: [104.2, 35.8],
        mapStyle: 'amap://styles/light',
        features: ['bg', 'point', 'road', 'building'],
        showLabel: true,
        showBuildingBlock: true,
        resizeEnable: true,
    });

    satelliteLayer = new AMap.TileLayer.Satellite({ zIndex: 10 });
    roadNetLayer = new AMap.TileLayer.RoadNet({ zIndex: 11 });
    if (isSatellite.value) applyBaseLayer();

    map.setFeatures(['bg', 'point', 'road', 'building']);
    map.on('click', onMapClick);
    map.on('hotspotclick', onHotspotClick);
    map.on('mouseout', () => {
        if (hoverCode) clearHoverArea(hoverCode);
    });

    renderArea('100000', 'overview');
}

onMounted(initMap);

onUnmounted(() => {
    clearAreaLines();
    clearAreaLayer();
    if (pickedPlaceMarker) {
        map?.remove(pickedPlaceMarker);
        pickedPlaceMarker = null;
    }
    if (pickedPlaceCircle) {
        map?.remove(pickedPlaceCircle);
        pickedPlaceCircle = null;
    }
    map?.destroy();
});

onBeforeRouteLeave(() => {
    stopLineLoad();
});
</script>
