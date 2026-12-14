import { UploadQueueItemStatus } from '@anzusystems/common-admin'
import type { UploadQueueItem, UploadQueueItemStatusType } from '@anzusystems/common-admin'

import { rowFinishedAnyway } from '@/domains/coreDam/shared/services/upload/rowFinishedAnyway'

/** The library's: once the file is sent, the DAM finishes it whatever the row does, so there is nothing to cancel (#88055). */
export const ROW_CANCEL_STATUSES: readonly UploadQueueItemStatusType[] = [
  UploadQueueItemStatus.Loading,
  UploadQueueItemStatus.Waiting,
  UploadQueueItemStatus.Uploading,
]

export const rowCancelable = (item: UploadQueueItem) =>
  !rowFinishedAnyway(item) && ROW_CANCEL_STATUSES.includes(item.status)

/** As the library's `uploadFinishInFlight`, which it does not export. */
export const rowFinishSent = (item: UploadQueueItem) =>
  item.status === UploadQueueItemStatus.Uploading && item.finishSent === true
