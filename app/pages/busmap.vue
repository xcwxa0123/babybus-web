<template>
  <div class="busmap-page">
    <ClientOnly>
      <Map keyword="" />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
useHead({ bodyAttrs: { class: 'busmap-workspace' } })

// 地图工作区与标题浮层由 Map.vue 管理；此页只负责固定视口版式。
</script>

<style scoped>
.busmap-page {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* 地图是固定视口工作区：关闭本页的文档滚动，把可用高度留给工作区。 */
:global(body.busmap-workspace) {
  height: 100dvh;
  overflow: hidden;
}

:global(body.busmap-workspace .app-shell) {
  height: 100dvh;
  min-height: 0;
  overflow: hidden;
}

:global(body.busmap-workspace .app-shell > header) {
  flex: 0 0 7.9vh;
}

:global(body.busmap-workspace .app-shell > main) {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

:global(body.busmap-workspace .foot-hem) {
  display: none;
}

:global(body.busmap-workspace footer) {
  height: 34px;
  flex: 0 0 34px;
  padding: 6px 20px;
}

:global(body.busmap-workspace .footer-logo) {
  display: none;
}

:global(body.busmap-workspace .footer-sub) {
  font-size: 10px;
  line-height: 22px;
  letter-spacing: .5px;
}

.busmap-page {
  --map-page-gutter: clamp(20px, 4vw, 56px);
  width: 100%;
  max-width: 1720px;
  margin: 0 auto;
  padding: 6px var(--map-page-gutter) 14px;
  box-sizing: border-box;
}

/* 地图直接占据工作区高度，标题以小型浮标放在地图上沿。 */
.busmap-page :deep(.map-wrapper) {
  height: auto;
  min-height: 0;
  flex: 1 1 auto;
}

@media (max-width: 760px) {
  .busmap-page {
    --map-page-gutter: 14px;
    padding-top: 4px;
    padding-bottom: 10px;
  }

  .busmap-page :deep(.map-wrapper) {
    height: auto;
    min-height: 0;
    flex: 1 1 auto;
  }
}

</style>
