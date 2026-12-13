import { UploadQueueItemStatus } from '@anzusystems/common-admin'
import type { UploadQueueItem } from '@anzusystems/common-admin'

/**
 * A row whose file the DAM finishes whatever a stop does (#88055): the server processes it, or its finish request is sent.
 * As the library's own queue tells it in its stop question. Its `uploadFinishInFlight` is not exported.
 */
export const rowFinishedAnyway = (item: UploadQueueItem) =>
  item.status === UploadQueueItemStatus.Processing ||
  (item.status === UploadQueueItemStatus.Uploading && item.finishSent === true)
