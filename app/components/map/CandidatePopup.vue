<template>
    <div
        v-if="visible"
        class="candidate-popup"
        :style="{ left: x + 'px', top: y + 'px' }"
    >
        <div class="candidate-title">经过此处的 {{ lines.length }} 条线路</div>
        <div
            v-for="c in lines"
            :key="c.id"
            class="candidate-item"
            :class="{ active: activeId === c.id }"
            :style="{
                '--line-color': c.color,
                '--line-gradient': gradientOf(c.color, c.color2),
            }"
            @mouseenter="emit('hover', c.id)"
            @mouseleave="emit('leave', c.id)"
            @click="emit('select', c.id)"
        >
            <span class="color-dot"></span>
            <span class="candidate-name">{{ c.name }}</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { gradientOf, type LineCandidate } from '~/types/map';

defineProps<{
    visible: boolean;
    x: number;
    y: number;
    lines: LineCandidate[];
    activeId: string | null;
}>();

const emit = defineEmits<{
    hover: [busId: string];
    leave: [busId: string];
    select: [busId: string];
}>();
</script>
