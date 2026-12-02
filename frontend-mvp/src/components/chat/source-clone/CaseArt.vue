<script setup lang="ts">
import type { CaseArtKind } from '@/utils/casePrototypeStore'

const props = withDefaults(defineProps<{ kind?: CaseArtKind }>(), { kind: 'report' })

const tableRows = [0, 1, 2, 3, 4]
</script>

<template>
  <svg v-if="kind === 'report'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" aria-hidden="true">
    <rect width="320" height="200" fill="#FFF6EF" />
    <rect x="24" y="22" width="272" height="156" rx="8" fill="#fff" />
    <rect x="40" y="38" width="86" height="8" rx="4" fill="#1F2430" />
    <rect x="40" y="54" width="52" height="6" rx="3" fill="#D7DCE4" />
    <rect x="216" y="36" width="64" height="18" rx="9" fill="#FFE3D2" />
    <rect x="226" y="43" width="44" height="4" rx="2" fill="#FF8A4C" />
    <rect x="40" y="86" width="26" height="56" rx="5" fill="#FFD3B8" />
    <rect x="76" y="104" width="26" height="38" rx="5" fill="#FFB584" />
    <rect x="112" y="76" width="26" height="66" rx="5" fill="#FF8A4C" />
    <rect x="148" y="96" width="26" height="46" rx="5" fill="#FFD3B8" />
    <path d="M188 132 L210 106 L232 118 L256 88 L280 96" fill="none" stroke="#1F2430" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="280" cy="96" r="3.4" fill="#1F2430" />
    <rect x="40" y="156" width="120" height="5" rx="2.5" fill="#EDF0F4" />
  </svg>
  <svg v-else-if="kind === 'live'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" aria-hidden="true">
    <rect width="320" height="200" fill="#1B1F27" />
    <rect x="24" y="26" width="120" height="9" rx="4" fill="#fff" opacity=".92" />
    <rect x="24" y="44" width="72" height="6" rx="3" fill="#fff" opacity=".38" />
    <rect x="24" y="72" width="272" height="1" fill="#fff" opacity=".14" />
    <circle cx="34" cy="90" r="4" fill="#FF7A33" />
    <rect x="48" y="85" width="66" height="9" rx="4" fill="#fff" opacity=".82" />
    <rect x="128" y="86" width="96" height="6" rx="3" fill="#fff" opacity=".28" />
    <circle cx="34" cy="122" r="4" fill="#fff" opacity=".3" />
    <rect x="48" y="117" width="88" height="9" rx="4" fill="#fff" opacity=".5" />
    <rect x="128" y="118" width="70" height="6" rx="3" fill="#fff" opacity=".22" />
    <circle cx="34" cy="154" r="4" fill="#fff" opacity=".3" />
    <rect x="48" y="149" width="58" height="9" rx="4" fill="#fff" opacity=".5" />
    <rect x="128" y="150" width="110" height="6" rx="3" fill="#fff" opacity=".22" />
    <rect x="248" y="78" width="40" height="24" rx="6" fill="#FF7A33" opacity=".85" />
  </svg>
  <svg v-else-if="kind === 'table'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" aria-hidden="true">
    <rect width="320" height="200" fill="#F5F7FA" />
    <rect x="22" y="26" width="276" height="148" rx="8" fill="#fff" />
    <rect x="22" y="26" width="276" height="26" rx="8" fill="#EDF1F6" />
    <rect x="32" y="35" width="40" height="6" rx="3" fill="#9AA6B8" />
    <rect x="92" y="35" width="34" height="6" rx="3" fill="#9AA6B8" />
    <rect x="146" y="35" width="34" height="6" rx="3" fill="#9AA6B8" />
    <rect x="200" y="35" width="34" height="6" rx="3" fill="#9AA6B8" />
    <rect x="254" y="35" width="30" height="6" rx="3" fill="#9AA6B8" />
    <g v-for="i in tableRows" :key="i">
      <rect x="32" :y="64 + i * 22" width="44" height="6" rx="3" fill="#DDE3EC" />
      <rect x="92" :y="64 + i * 22" width="28" height="6" rx="3" fill="#E7ECF3" />
      <rect x="146" :y="64 + i * 22" width="28" height="6" rx="3" fill="#E7ECF3" />
      <rect x="200" :y="64 + i * 22" width="34" height="9" rx="4" :fill="i === 2 ? '#FFD9C4' : '#F2F5F9'" />
      <rect x="254" :y="64 + i * 22" width="26" height="6" rx="3" fill="#E7ECF3" />
    </g>
    <rect x="32" y="164" width="72" height="5" rx="2.5" fill="#EDF1F6" />
  </svg>
  <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" aria-hidden="true">
    <rect width="320" height="200" fill="#FFF1E6" />
    <rect x="112" y="18" width="96" height="180" rx="14" fill="#fff" />
    <rect x="120" y="30" width="80" height="42" rx="6" fill="#FFD9C4" />
    <rect x="128" y="42" width="40" height="6" rx="3" fill="#FF8A4C" />
    <rect x="128" y="54" width="56" height="4" rx="2" fill="#FFC3A1" />
    <rect x="120" y="80" width="62" height="7" rx="3.5" fill="#2A2F38" />
    <rect x="120" y="94" width="80" height="4" rx="2" fill="#E3E7ED" />
    <rect x="120" y="104" width="74" height="4" rx="2" fill="#E3E7ED" />
    <rect x="120" y="114" width="52" height="4" rx="2" fill="#E3E7ED" />
    <rect x="120" y="132" width="80" height="18" rx="9" fill="#FF6B1A" />
    <rect x="120" y="158" width="80" height="4" rx="2" fill="#EDF0F4" />
    <rect x="120" y="168" width="60" height="4" rx="2" fill="#EDF0F4" />
    <circle cx="44" cy="60" r="14" fill="#FFD9C4" />
    <circle cx="276" cy="120" r="18" fill="#FFE3D2" />
  </svg>
</template>
