<script setup lang="ts">
import { computed } from 'vue'
import { FileText } from 'lucide-vue-next'
import type { PrototypeCase } from '@/utils/casePrototypeStore'
import CaseArt from './CaseArt.vue'

const props = defineProps<{ item: PrototypeCase }>()
defineEmits<{ open: [] }>()

const coverUrl = computed(() =>
  props.item.image?.dataUrl
  ?? props.item.artifacts?.find(asset => asset.dataUrl.startsWith('data:image/'))?.dataUrl
  ?? '',
)
const artifactCount = computed(() => props.item.artifacts?.length ?? 0)
</script>

<template>
  <button type="button" class="case-card" :title="item.title" @click="$emit('open')">
    <span class="case-card__thumb">
      <span class="case-card__badge">{{ item.tag }}</span>
      <span v-if="artifactCount" class="case-card__artifact">
        <FileText :size="10" />{{ artifactCount }} 个产物
      </span>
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
    <span class="case-card__body">
      <strong>{{ item.title }}</strong>
      <em>{{ item.value }}</em>
    </span>
  </button>
</template>

<style scoped>
.case-card {
  display: flex;
  flex: 0 0 174px;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e8eaee;
  border-radius: 12px;
  padding: 0;
  background: #fff;
  box-shadow: 0 1px 2px rgba(20, 22, 26, 0.04);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  scroll-snap-align: start;
  transition:
    transform 180ms ease,
    box-shadow 180ms ease,
    border-color 180ms ease;
}

.case-card:hover {
  transform: translateY(-2px);
  border-color: #dde1e7;
  box-shadow: 0 8px 24px rgba(20, 22, 26, 0.08);
}

.case-card__thumb {
  position: relative;
  display: block;
  overflow: hidden;
  aspect-ratio: 16 / 10;
  background: #f7f8fa;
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
  left: 7px;
  top: 7px;
  border-radius: 4px;
  padding: 2px 5px;
  background: rgba(20, 22, 26, 0.62);
  color: #fff;
  font-size: 9.5px;
  font-weight: 600;
}

.case-card__artifact {
  position: absolute;
  right: 7px;
  bottom: 7px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border-radius: 4px;
  padding: 2px 6px;
  background: rgba(20, 22, 26, 0.62);
  color: #fff;
  font-size: 9.5px;
  font-weight: 500;
  white-space: nowrap;
}

.case-card__artifact svg {
  width: 10px;
  height: 10px;
  flex: 0 0 10px;
}

.case-card__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px 10px;
}

.case-card__body strong {
  display: -webkit-box;
  overflow: hidden;
  min-height: 32px;
  color: #14161a;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.32;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.case-card__body em {
  overflow: hidden;
  color: #e85a0c;
  font-size: 11px;
  font-style: normal;
  line-height: 1.3;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
