import type { VideoCapability } from '@/types/video-generation'

export const videoCapabilities: VideoCapability[] = [
  { operator: 'storyboard', title: '视频分镜', description: '基于多模态大模型对视频进行场景切分、全局角色提取、场景视频切片和人物图片生成。', namePrefix: '视频分镜', processingLabel: '拆解中' },
  { operator: 'prompt-reverse', title: '视频提示词反推', description: '理解源视频和分镜片段，按片段反推可用于视频复刻的结构化提示词，保留已验证的主体、动作、镜头、台词和声音事实，并支持视觉与音色风格控制。', namePrefix: '视频提示词反推', processingLabel: '生成中' },
  { operator: 'image-generate', title: '图片素材', description: '从模特图、商品图、场景图中提取关键特征，支持 AI 提取与图片拼接两种生成方式，为视频生成提供高质量素材参考。', namePrefix: '图片素材', processingLabel: '生成中' },
  { operator: 'prompt-generate', title: '视频提示词生成', description: '根据通用视频需求或当前口播单分镜及可选参考图片，生成可直接用于视频制作的纯文本提示词。', namePrefix: '视频提示词生成', processingLabel: '生成中' },
  { operator: 'video-generate', title: '视频生成', description: '以 Seedance 2.0/2.5 及 Seedance 2.0 Fast/Mini模型为核心，围绕视频生成的前置、后置链路，叠加视频格式转换、视频切分、视频修复、字幕生成、音视频合并、视频超分等能力，扩展。', namePrefix: '视频生成', processingLabel: '生成中' },
  { operator: 'video-super-resolution', title: '视频超分', description: '对接火山引擎 LAS 超分算子，将低分辨率视频智能增强为 720p/1080p/1440p/4K 高清版本，支持双视频对比播放与结果下载。', namePrefix: '视频超分', processingLabel: '超分中' },
  { operator: 'video-transfer', title: '视频转存', description: '粘贴抖音视频链接，一键转存为内部可用视频文件，支持任务列表与转存详情查看。', namePrefix: '视频转存', processingLabel: '转存中' },
  { operator: 'speech-synthesis', title: '语音合成', description: '将文本转为自然配音，选择预置音色、调整语速，支持音频与 SRT 字幕下载。', namePrefix: '语音合成', processingLabel: '语音合成中' },
  { operator: 'element-replace', title: '元素替换', description: '替换视频中的人物、商品或背景，支持多组元素与参考图匹配，保留原视频的动作与镜头。', namePrefix: '元素替换', processingLabel: '替换中' },
  { operator: 'audio-video-merge', title: '音视频合成', description: '按顺序组合一段或多段视频与音频，并通过调整音频或视频时长生成完整视频。', namePrefix: '音视频合成', processingLabel: '合成中' },
]
