<script setup lang="ts">
import { ref } from 'vue'
import videoUrl from '../../output/video/aima-demo.mp4?url'

const player = ref<HTMLDialogElement>()
const video = ref<HTMLVideoElement>()
const launchButton = ref<HTMLButtonElement>()

function openDemo() {
  player.value?.showModal()
  void video.value?.play().catch(() => {
    video.value?.focus()
  })
}

function closeDemo() {
  if (video.value) {
    video.value.pause()
    video.value.currentTime = 0
  }
  launchButton.value?.focus()
}
</script>

<template>
  <button ref="launchButton" class="demo-play" type="button" @click="openDemo">
    デモ動画を再生（50秒）
  </button>

  <Teleport to="body">
    <dialog
      ref="player"
      class="demo-player"
      aria-label="aimaのデモ動画"
      @close="closeDemo"
      @keydown.stop
      @keyup.stop
    >
      <button
        class="demo-close"
        type="button"
        autofocus
        @click="player?.close()"
      >
        スライドに戻る
      </button>
      <video
        ref="video"
        :src="videoUrl"
        controls
        muted
        playsinline
        preload="metadata"
        aria-label="aimaの字幕付きデモ動画"
        @ended="player?.close()"
      />
    </dialog>
  </Teleport>
</template>

<style scoped>
.demo-play,
.demo-close {
  border: 0;
  border-radius: 8px;
  padding: 0.55em 0.95em;
  font-weight: 700;
  cursor: pointer;
}
.demo-play {
  margin-top: 14px;
  background: var(--accent);
  color: white;
  font-size: 16px;
}
.demo-player {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(96vw, 150vh);
  max-width: 1920px;
  max-height: 94vh;
  padding: 12px;
  border-radius: 16px;
  background: #202626;
}
.demo-player::backdrop {
  background: #101414e8;
}
.demo-player video {
  display: block;
  width: 100%;
  max-height: 82vh;
}
.demo-close {
  display: block;
  margin: 0 0 8px auto;
  background: white;
  color: #202626;
}
@media print {
  .demo-play,
  .demo-player {
    display: none !important;
  }
}
</style>
