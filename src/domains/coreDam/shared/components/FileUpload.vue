<script setup lang="ts">
import {
  arrayFlatten,
  arrayFromArgs,
  errorText,
  isArray,
  useAlerts,
  useDropzoneGlobalDragState,
  useFormatAndSizeCheck,
} from '@anzusystems/common-admin'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

type InputRef = null | HTMLInputElement

const props = withDefaults(
  defineProps<{
    fileInputKey: number
    variant?: 'dropzone-fullscreen' | 'button' | 'icon' | 'slot-upload'
    accept?: string // example: 'image/*,.jpg'
    maxSizes?: Record<string, number> // example: { 'image/*': 20000 } or { 'image/png': 20000, 'image/jpg': 20000 } or { '.jpg': 20000, '.png': 20000 } or { '*': 20000, }
    directory?: boolean
    disableTraverse?: boolean
    multiple?: boolean
    buttonText?: string
    height?: number
    disabled?: boolean
  }>(),
  {
    variant: 'dropzone-fullscreen',
    accept: undefined,
    maxSizes: undefined,
    directory: false,
    disableTraverse: false,
    multiple: true,
    buttonText: '',
    height: 34,
    disabled: false,
  }
)

const emit = defineEmits<{ change: [event: DragEvent]; filesInput: [files: File[]] }>()

const BLOCK_DOUBLE_CLICK_MS = 200

const { t } = useI18n()

const inputRef = ref<InputRef>(null)

// eslint-disable-next-line vue/no-setup-props-reactivity-loss
const selectedFiles = ref<File[] | File | null>(props.multiple ? [] : null)

const blockDoubleClick = ref(false)

const clickDropzone = () => {
  if (blockDoubleClick.value === true) {
    return
  }
  blockDoubleClick.value = true
  inputRef.value?.click()
  setTimeout(() => {
    blockDoubleClick.value = false
  }, BLOCK_DOUBLE_CLICK_MS)
}

const onDrop = (event: DragEvent) => {
  event.preventDefault()
  event.stopPropagation()
  hideDragOverWindow()
  if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length > 0) {
    onFileChange(event)
  }
}

// Local declarations shadow the DOM ones to add the error callback the platform calls.
interface FileSystemFileEntry extends FileSystemEntry {
  file(callback: (file: File) => void, errorCallback?: (error: unknown) => void): void
}

interface FileSystemDirectoryReader {
  readEntries(callback: (entries: FileSystemEntry[]) => void, errorCallback?: (error: unknown) => void): void
}

interface FileSystemDirectoryEntry extends FileSystemEntry {
  createReader(): FileSystemDirectoryReader
}

// Type guards to narrow the types
function isFileEntry(entry: FileSystemEntry): entry is FileSystemFileEntry {
  return entry.isFile
}

function isDirectoryEntry(entry: FileSystemEntry): entry is FileSystemDirectoryEntry {
  return entry.isDirectory
}

function flattenFileArray(array: (File | File[])[]): File[] {
  const result: File[] = []

  for (const item of array) {
    if (Array.isArray(item)) {
      result.push(...item)
    } else {
      result.push(item)
    }
  }

  return result
}

/*
 * `readEntries` answers in batches (Chromium caps them at 100).
 * The same reader must be called until it returns an empty batch.
 */
const readAllEntries = (reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> =>
  new Promise((resolve, reject) => {
    const entries: FileSystemEntry[] = []
    const readBatch = () => {
      reader.readEntries((batch: FileSystemEntry[]) => {
        if (batch.length === 0) {
          resolve(entries)

          return
        }
        entries.push(...batch)
        readBatch()
      }, reject)
    }
    readBatch()
  })

type SettledEntry = { read: true; value: File | File[] } | { read: false; reason: unknown }

const settleEntry = (entry: Promise<File | File[]>): Promise<SettledEntry> =>
  entry.then(
    (value): SettledEntry => ({ read: true, value }),
    (reason): SettledEntry => ({ read: false, reason })
  )

const collectRead = (results: SettledEntry[]): (File | File[])[] => {
  const read: (File | File[])[] = []
  results.forEach((result) => {
    if (result.read) read.push(result.value)
    else console.error('FileUpload: a dropped entry could not be read', errorText(result.reason))
  })

  return read
}

const traverseFileTree = (item: FileSystemEntry, path = '') =>
  // Based on https://stackoverflow.com/questions/3590058
  new Promise<File | File[]>((resolve, reject) => {
    if (isFileEntry(item)) {
      item.file((file: File) => {
        ;(file as File & { $path: string }).$path = path
        resolve(file)
      }, reject)
    } else if (isDirectoryEntry(item)) {
      readAllEntries(item.createReader())
        .then((entries) => {
          const queue: Promise<File | File[]>[] = []
          for (let i = 0; i < entries.length; i++) {
            queue.push(traverseFileTree(entries[i], path + item.name + '/'))
          }

          // Each entry settles on its own. Otherwise one unreadable file discards the whole folder.
          return Promise.all(queue.map(settleEntry)).then((results) => {
            resolve(flattenFileArray(collectRead(results)))
          })
        })
        .catch(reject)
    } else {
      // Neither a file nor a directory. Left unsettled, the whole drop would produce no reaction.
      resolve([])
    }
  })

const setFiles = (files: File[] | undefined = []) => {
  if (!files) {
    selectedFiles.value = props.multiple ? [] : null
    return
  } else if (props.multiple) {
    const filesArray = []
    for (let i = 0; i < files.length; i++) {
      filesArray.push(files[i])
    }
    selectedFiles.value = filesArray
    return
  }
  selectedFiles.value = files[0] || null
}

const onFileChange = (event: Event) => {
  const dragEvent = event as DragEvent
  emit('change', dragEvent)
  const items = dragEvent.dataTransfer && dragEvent.dataTransfer.items
  if (items && !props.disableTraverse) {
    const queue = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i].webkitGetAsEntry()
      if (item) {
        queue.push(traverseFileTree(item))
      }
    }
    // Each entry settles on its own: `Promise.all` would discard every file that did read.
    Promise.all(queue.map(settleEntry)).then((results) => {
      setFiles(arrayFromArgs<File>(collectRead(results) as File[]))
    })
    return
  }
  // @ts-ignore
  if (dragEvent && dragEvent.target && dragEvent.target.files) {
    // @ts-ignore
    setFiles(dragEvent.target.files)
    // `setFiles` copied the files. Cleared, so picking the same file again fires a change, as in the library's `AFileInput`.
    ;(dragEvent.target as HTMLInputElement).value = ''
  } else if (dragEvent && dragEvent.dataTransfer && dragEvent.dataTransfer.files) {
    setFiles(Array.from(dragEvent.dataTransfer.files as ArrayLike<File>))
  }
}

const { isDraggingFile: dragOverWindow } = useDropzoneGlobalDragState()
const hideDragOverWindow = () => {
  dragOverWindow.value = false
}

const onReset = () => {
  selectedFiles.value = props.multiple ? [] : null
}

const { checkFormatsAndSizes: keepCorrectFiles } = useFormatAndSizeCheck(
  () => props.accept,
  () => props.maxSizes
)

// The library's check with its warning off: the warning uses admin-dam's own text.
const checkFormatsAndSizes = (files: File[]) => {
  const validFiles = keepCorrectFiles(files, true)
  const incorrectFileNames = files.filter((file) => !validFiles.includes(file)).map((file) => file.name)
  if (incorrectFileNames.length) {
    const { showWarning } = useAlerts()
    showWarning(t('system.upload.incorrectFormatSize') + ':' + incorrectFileNames.join(', '))
  }

  return validFiles
}

watch(selectedFiles, (newValue, oldValue) => {
  if (
    newValue === oldValue ||
    (isArray(newValue) &&
      isArray(oldValue) &&
      newValue.length === oldValue.length &&
      newValue.every((v, i) => v === oldValue[i]))
  ) {
    return
  }
  if (!newValue && props.multiple) {
    emit('filesInput', [])
    return
  }
  if (isArray(newValue)) {
    emit('filesInput', checkFormatsAndSizes(arrayFlatten(newValue)))
    return
  }
  if (newValue) {
    emit('filesInput', checkFormatsAndSizes([newValue]))
  }
})
</script>

<template>
  <div
    v-if="variant === 'icon'"
    class="dam-upload-icon d-inline-flex"
  >
    <VBtn
      :aria-label="t('system.upload.add')"
      icon
      variant="text"
      :height="height"
      :width="height"
      @click.stop="clickDropzone"
    >
      <VIcon icon="mdi-plus" />
      <VTooltip
        activator="parent"
        location="bottom"
      >
        {{ t('system.upload.add') }}
      </VTooltip>
    </VBtn>
  </div>
  <VBtn
    v-if="variant === 'slot-upload'"
    :aria-label="t('system.upload.add')"
    icon
    variant="flat"
    :height="height"
    :width="height"
    :disabled="disabled"
    @click.stop="clickDropzone"
  >
    <VIcon
      icon="mdi-plus"
      :size="18"
    />
    <VTooltip
      activator="parent"
      location="bottom"
    >
      {{ t('system.upload.add') }}
    </VTooltip>
  </VBtn>
  <div
    v-if="variant === 'button'"
    class="dam-upload-button d-inline-flex"
  >
    <VBtn
      color="primary"
      rounded="pill"
      variant="flat"
      :height="height"
      @click.stop="clickDropzone"
    >
      <template #prepend>
        <VIcon icon="mdi-upload" />
      </template>
      {{ buttonText }}
    </VBtn>
  </div>
  <div
    v-show="dragOverWindow"
    v-if="variant === 'dropzone-fullscreen'"
    class="dam-upload-dropzone dam-upload-dropzone--fullscreen"
    @drop="onDrop"
    @click.stop="clickDropzone"
  >
    <div class="text-display-large">
      {{ t('system.upload.dragAndDrop') }}
    </div>
  </div>
  <input
    ref="inputRef"
    :key="fileInputKey"
    :accept="accept"
    :multiple="multiple"
    :webkitdirectory="directory"
    hidden
    tabindex="-1"
    type="file"
    @change="onFileChange"
    @reset="onReset"
  />
</template>

<style lang="scss">
.dam-upload-dropzone {
  inset: 0;
  position: absolute;
  background-color: #e5edf1;
  outline: 2px dashed #bacfd4;
  outline-offset: -4px;
  display: flex;
  align-items: center;
  justify-content: center;

  &--fullscreen {
    position: fixed;
    z-index: 9999;
    text-align: center;
  }
}
</style>
