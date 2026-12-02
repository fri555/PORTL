import type { PrototypeCaseAsset } from './casePrototypeStore'

const MAX_CASE_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_CASE_ARTIFACT_BYTES = 1024 * 1024
const MAX_CASE_ARTIFACTS = 3
const CASE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('文件读取失败，请重试'))
    reader.readAsDataURL(file)
  })
}

function assetId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export async function readCaseImage(file: File): Promise<PrototypeCaseAsset> {
  if (!CASE_IMAGE_TYPES.has(file.type)) throw new Error('案例图片仅支持 JPG、PNG、WebP 或 GIF')
  if (file.size > MAX_CASE_IMAGE_BYTES) throw new Error('案例图片不能超过 2MB')
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const context = canvas.getContext('2d')
        if (!context) { resolve(String(reader.result)); return }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      image.onerror = () => reject(new Error('图片无法解析，请更换图片'))
      image.src = String(reader.result)
    }
    reader.onerror = () => reject(new Error('图片读取失败，请重试'))
    reader.readAsDataURL(file)
  })
  return { id: assetId('image'), name: file.name, size: file.size, dataUrl }
}

export async function readCaseArtifacts(files: File[]): Promise<PrototypeCaseAsset[]> {
  if (files.length > MAX_CASE_ARTIFACTS) throw new Error('每个案例最多上传 3 个产物文件')
  return Promise.all(files.map(async file => {
    if (file.size > MAX_CASE_ARTIFACT_BYTES) throw new Error(`产物文件「${file.name}」不能超过 1MB`)
    return { id: assetId('artifact'), name: file.name, size: file.size, dataUrl: await readFile(file) }
  }))
}
