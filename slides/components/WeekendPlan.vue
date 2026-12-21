<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'

const plans = [
  { place: '駅前公園', title: 'コーヒー片手にお散歩', cost: '一人 450円', route: '公園の入口で待ち合わせ。コーヒーを買って、木陰の遊歩道をゆっくり歩く。' },
  { place: '駅前ギャラリー', title: '二人で写真展めぐり', cost: '入場無料', route: '駅の改札で集合。歩いてすぐのギャラリーで街の写真展を楽しむ。' },
]
const index = ref(0)
const plan = computed(() => plans[index.value])
const status = ref<'ready' | 'waiting' | 'agreed'>('ready')
let timer: ReturnType<typeof setTimeout>
function confirm() {
  status.value = 'waiting'
  timer = setTimeout(() => { status.value = 'agreed' }, 1500)
}
function changePlan() {
  clearTimeout(timer)
  index.value = (index.value + 1) % plans.length
  status.value = 'ready'
}
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <div class="proposal">
    <div class="time">
      <b>土曜日</b>
      <strong>14:00<span>〜</span>15:30</strong>
      <div class="weather">
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="7" fill="#ffb737" />
          <path v-for="i in 8" :key="i" :transform="'rotate(' + i*45 + ' 16 16)'" d="M16 2v3" stroke="#ffb737" stroke-width="2.5" stroke-linecap="round" />
        </svg>
        晴れ　22℃
      </div>
    </div>
    <div class="details" aria-live="polite">
      <div class="place">{{ plan.place }}　·　{{ plan.cost }}</div>
      <h2>{{ plan.title }}</h2>
      <div class="route">{{ plan.route }}</div>
      <div v-if="status === 'ready'" class="actions">
        <button type="button" @click.stop="confirm">これで決定</button>
        <button type="button" @click.stop="changePlan">別のプランを探す</button>
      </div>
      <div v-else class="actions">
        <strong>{{ status === 'waiting' ? '相手の確認を待っています…' : '二人とも賛成。土曜14時に決定！' }}</strong>
        <button v-if="status === 'agreed'" type="button" @click.stop="status = 'ready'; index = 0">最初に戻る</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.proposal { display: grid; grid-template-columns: 32% 1fr; border-radius: 12px; overflow: hidden; background: white; border: 1px solid var(--line); margin-top: 35px; }
.time { background: var(--soft); color: var(--ink); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; font-size: 24px; }
.time strong { font-size: 34px; font-variant-numeric: tabular-nums; }
.time span { font-size: 23px; padding: 0 5px; }
.weather, .actions { display: flex; align-items: center; gap: 12px; }
.weather { font-size: 21px; }
.details { padding: 35px 34px; }
.place, .actions strong { color: var(--accent); font-size: 20px; font-weight: 750; }
.details h2 { font-size: 35px; margin: 12px 0 15px; }
.route { font-size: 21px; line-height: 1.65; min-height: 70px; }
.actions { margin-top: 24px; min-height: 55px; }
button { background: var(--soft); color: var(--ink); font: inherit; font-size: 18px; font-weight: 700; padding: 13px 20px; border-radius: 8px; cursor: pointer; }
button:first-child { color: white; background: var(--accent); }
button:hover { filter: brightness(.94); }
</style>
