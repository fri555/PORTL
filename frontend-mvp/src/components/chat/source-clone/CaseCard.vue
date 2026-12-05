<script setup lang="ts">
import { computed } from 'vue'
import type { PrototypeCase } from '@/utils/casePrototypeStore'
import CaseArt from './CaseArt.vue'

const props = defineProps<{ item: PrototypeCase; wide?: boolean }>()
defineEmits<{ open: [] }>()

const coverUrl = computed(() =>
  props.item.image?.dataUrl
  ?? props.item.artifacts?.find(asset => asset.dataUrl.startsWith('data:image/'))?.dataUrl
  ?? '',
)
</script>

<template>
  <button type="button" class="case-card" :class="{ 'case-card--wide': props.wide }" :title="item.title" @click="$emit('open')">
    <span class="case-card__thumb">
      <span class="case-card__badge">{{ item.tag }}</span>
      <img
        v-if="coverUrl"
        class="case-card__image"
        :src="coverUrl"
        :alt="item.title"
        loading="lazy"
        decoding="async"
      />
      <CaseArt v-else :kind="item.art" />
    </span>
    <strong class="case-card__title">{{ item.title }}</strong>
  </button>
</template>

<style scoped>
.case-card {
  display: flex;
  flex: 0 0 190px;
  flex-direction: column;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: center;
  cursor: pointer;
  scroll-snap-align: start;
  transition: transform 180ms ease;
}

.case-card:hover {
  transform: translateY(-2px);
}

.case-card--wide {
  flex: 0 0 214px;
}

.case-card__thumb {
  position: relative;
  display: block;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  background: #f7f8fa;
  box-shadow: 0 1px 2px rgba(20, 22, 26, 0.06);
  transition: box-shadow 180ms ease;
}

.case-card:hover .case-card__thumb {
  box-shadow: 0 8px 20px rgba(20, 22, 26, 0.12);
}

.case-card__thumb > svg,
.case-card__image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.case-card__badge {
  position: absolute;
  left: 8px;
  top: 8px;
  border-radius: 5px;
  padding: 2px 7px;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(4px);
  color: #3d434d;
  font-size: 10.5px;
  font-weight: 600;
}

.case-card__title {
  margin-top: 12px;
  overflow: hidden;
  color: #3d4147;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
  text-overflow: ellipsis;
  transition: color 180ms ease;
}

.case-card--wide .case-card__title {
  font-size: 14px;
}

.case-card:hover .case-card__title {
  color: #e85a0c;
}
</style>
