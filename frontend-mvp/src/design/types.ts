export type TmSelectOption = {
  label: string
  value: string | number
  disabled?: boolean
}

export type TmTableColumn = {
  key: string
  title: string
  width?: string
  align?: 'left' | 'center' | 'right'
}

export type TmTabItem = {
  label: string
  value: string
  disabled?: boolean
}

export type ListPageRow = {
  id: string
  name: string
  owner: string
  status: '进行中' | '已完成' | '已暂停'
  updatedAt: string
}
