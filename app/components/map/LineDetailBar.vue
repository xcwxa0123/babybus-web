<template>
    <div
        v-if="line"
        class="detail-bar"
        :class="{ collapsed }"
        :style="{
            '--line-color': line.color,
            '--line-gradient': gradientOf(line.color, line.color2),
        }"
    >
        <div class="detail-header">
            <div class="detail-title" v-show="!collapsed">
                <span class="color-dot"></span>
                <span class="detail-name">{{ line.name }}</span>
                <el-tag v-if="isReverse" size="small" type="warning" effect="light" round>反向</el-tag>
                <span v-if="line.start_stop || line.end_stop" class="detail-route">
                    {{ line.start_stop || '-' }} 至 {{ line.end_stop || '-' }}
                </span>
            </div>
            <div v-show="collapsed" class="detail-title-mini">
                <span class="color-dot"></span>
                <span>{{ line.name }}</span>
                <small>{{ line.busstops?.length ?? 0 }} 站</small>
            </div>
            <div class="detail-header-actions">
                <el-button
                    v-show="!collapsed"
                    size="small"
                    type="primary"
                    plain
                    :disabled="!hasOpposite"
                    @click="emit('toggle-reverse')"
                >
                    {{ isReverse ? '切换到正向' : '切换反向' }}
                </el-button>
                <el-button
                    class="collapse-btn"
                    :title="collapsed ? '展开详情' : '收起详情'"
                    @click="emit('update:collapsed', !collapsed)"
                >
                    <el-icon v-if="collapsed"><ArrowUp /></el-icon>
                    <el-icon v-else><ArrowDown /></el-icon>
                </el-button>
                <el-button class="collapse-btn" title="取消选中" @click="emit('close')">
                    <el-icon><Close /></el-icon>
                </el-button>
            </div>
        </div>

        <div class="detail-body" :class="{ collapsed }">
            <div class="detail-inner">
                <div class="detail-grid">
                    <div class="detail-item">
                        <span class="label">类型</span>
                        <span class="value">{{ line.type || '-' }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">首班</span>
                        <span class="value">{{ line.start_time || '-' }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">末班</span>
                        <span class="value">{{ line.end_time || '-' }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">全程里程</span>
                        <span class="value">{{ line.distance ? line.distance + ' km' : '-' }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">起步价</span>
                        <span class="value">{{ priceText(line.basic_price) }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">全程票价</span>
                        <span class="value">{{ priceText(line.total_price) }}</span>
                    </div>
                    <div class="detail-item">
                        <span class="label">站点数</span>
                        <span class="value">{{ line.busstops?.length ?? 0 }} 站</span>
                    </div>
                </div>

                <div v-if="formattedTimeDesc !== '-'" class="detail-section">
                    <div class="label">详细时间</div>
                    <div class="timedesc">{{ formattedTimeDesc }}</div>
                </div>

                <div class="detail-section">
                    <div class="label">站点列表（点击站点可在地图居中查看）</div>
                    <div class="stop-tags">
                        <button
                            v-for="(stop, si) in line.busstops"
                            :key="stop.id + '-' + si"
                            type="button"
                            class="stop-tag"
                            @click="emit('focus-stop', stop)"
                        >
                            <i>{{ si + 1 }}</i>
                            <span>{{ stop.name }}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, Close } from '@element-plus/icons-vue';
import { computed } from 'vue';
import { formatTimeDesc } from '~/utils/busline';
import { gradientOf, type BusLine, type BusStop } from '~/types/map';

const props = defineProps<{
    line: BusLine | null;
    hasOpposite: boolean;
    isReverse: boolean;
    collapsed: boolean;
}>();

const emit = defineEmits<{
    'update:collapsed': [value: boolean];
    'toggle-reverse': [];
    'focus-stop': [stop: BusStop];
    close: [];
}>();

const formattedTimeDesc = computed(() => formatTimeDesc(props.line?.timedesc));

function priceText(v: any): string {
    return v === undefined || v === null || v === '' ? '-' : `${v} 元`;
}
</script>
