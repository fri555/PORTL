<script setup lang="ts">
withDefaults(defineProps<{
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger'
}>(), {
  tone: 'neutral',
})
</script>

<template>
  <span class="tm-tag" :class="`tm-tag--${tone}`"><slot /></span>
</template>

<style scoped>
.tm-tag {
  display: inline-flex;
  align-items: center;
  height: var(--tm-line-height-22);
  padding: 0 var(--tm-space-8);
  border: 1px solid transparent;
  border-radius: var(--tm-radius-4);
  font-size: var(--tm-font-size-12);
  line-height: var(--tm-line-height-20);
  white-space: nowrap;
}
.tm-tag--neutral { background: var(--tm-color-hover); color: var(--tm-color-text-2); }
.tm-tag--primary { background: var(--tm-color-primary-soft); color: var(--tm-color-primary); border-color: var(--tm-color-primary-border); }
.tm-tag--success { background: var(--tm-color-success-soft); color: var(--tm-color-success); }
.tm-tag--warning { background: var(--tm-color-warning-soft); color: var(--tm-color-warning); }
.tm-tag--danger { background: var(--tm-color-danger-soft); color: var(--tm-color-danger); }
</style>
