<template>
  <div class="coming-soon" data-testid="coming-soon">
    <img class="coming-soon__illustration" :src="comingSoonIllustration" alt="" aria-hidden="true" width="80" height="80" />
    <p class="coming-soon__text">该模块正在建设中，敬请期待</p>
  </div>
</template>

<script setup lang="ts">
import comingSoonIllustration from '@/assets/content-center/coming-soon.svg'
</script>

<style scoped>
.coming-soon{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:#fff;box-sizing:border-box}
.coming-soon__illustration{width:80px;height:80px;display:block}
.coming-soon__text{margin:0;font-size:14px;line-height:22px;color:#999}
</style>
