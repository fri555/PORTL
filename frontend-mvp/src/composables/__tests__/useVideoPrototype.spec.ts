import { beforeEach, describe, expect, it } from 'vitest'
import { listVideoTasks, saveVideoTask, removeVideoTask, videoTaskDisplayName, ensureDemoVideoTasks } from '../useVideoPrototype'
import type { VideoTask } from '@/types/video-generation'

const task: VideoTask = { id: 'test-1', operator: 'storyboard', name: '运动鞋分镜', status: 'processing', createdAt: '2026-10-21T10:00:00.000Z', input: { videoUrl: 'https://example.com/shoes.mp4', minDuration: 4, maxDuration: 14 } }
describe('video prototype task recovery', () => {
  beforeEach(() => localStorage.clear())
  it('recovers task inputs and completion changes without duplicating a task', () => {
    saveVideoTask(task)
    saveVideoTask({ ...task, status: 'completed' })
    const tasks = listVideoTasks()
    expect(tasks).toHaveLength(1)
    expect(tasks[0]?.status).toBe('completed')
    expect(tasks[0]?.input.videoUrl).toBe('https://example.com/shoes.mp4')
    expect(tasks[0]?.input.minDuration).toBe(4)
  })
  it('removes only the chosen task across capabilities', () => {
    saveVideoTask(task)
    saveVideoTask({ ...task, id: 'test-2', operator: 'prompt-reverse' })
    removeVideoTask('test-1')
    expect(listVideoTasks().map(item => item.id)).toEqual(['test-2'])
  })
  it('ignores malformed stored entries so task lists remain usable', () => {
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([null, { id: 'bad' }, task]))
    expect(listVideoTasks()).toEqual([task])
    localStorage.setItem('tianma-video-prototype-v1', 'broken-json')
    expect(listVideoTasks()).toEqual([])
  })
  it('derives display versions without changing the stored task name', () => {
    expect(videoTaskDisplayName({ name: '模特替换', version: 2 })).toBe('模特替换 V2')
    expect(videoTaskDisplayName({ name: '模特替换' })).toBe('模特替换 V1')
    expect(videoTaskDisplayName({ name: '模特替换', version: 4 })).toBe('模特替换 V4')
  })
  it('seeds populated video tasks only once', () => {
    ensureDemoVideoTasks()
    const seeded = listVideoTasks()
    expect(seeded).toHaveLength(23)
    expect(new Set(seeded.map(item => item.id)).size).toBe(seeded.length)
    expect(seeded.filter(item => item.status === 'completed')).toHaveLength(13)
    expect(seeded.filter(item => item.operator === 'element-replace').map(item => item.status))
      .toEqual(expect.arrayContaining(['completed', 'queued', 'processing', 'failed', 'timeout']))
    ensureDemoVideoTasks()
    expect(listVideoTasks()).toHaveLength(23)
  })
  it('upgrades the legacy seed without restoring deleted legacy demos', () => {
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ ...task, id: 'demo-element-2' }]))
    localStorage.setItem('tianma-video-demo-seed-v1', '1')
    ensureDemoVideoTasks()
    const upgraded = listVideoTasks()
    expect(upgraded).toHaveLength(14)
    expect(upgraded.some(item => item.id === 'demo-v2-storyboard-complete')).toBe(true)
    expect(upgraded.some(item => item.id === 'demo-element-8')).toBe(true)
    expect(upgraded.some(item => item.id === 'demo-video-1')).toBe(false)
    expect(upgraded.some(item => item.id === 'demo-element-2')).toBe(true)
  })
  it('does not restore a new demo task removed after seeding', () => {
    ensureDemoVideoTasks()
    removeVideoTask('demo-v2-video-complete')
    ensureDemoVideoTasks()
    expect(listVideoTasks().some(item => item.id === 'demo-v2-video-complete')).toBe(false)
  })
})
