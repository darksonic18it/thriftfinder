import { Loader2 } from 'lucide-react'
import React from 'react'

import './ConfirmDialog.css'
import { Button } from './ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from './ui/dialog'

export type ConfirmDialogTone = 'brand' | 'danger'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  /** Icon shown in the round badge at the top (e.g. <LogOut size={24} />). */
  icon: React.ReactNode
  /** Colours the icon badge and the confirm button. */
  tone?: ConfirmDialogTone
  title: string
  description: React.ReactNode
  /** Optional secondary text rendered in a callout under the description. */
  note?: React.ReactNode
  noteTone?: 'info' | 'warning'
  confirmLabel: string
  confirmIcon?: React.ReactNode
  cancelLabel?: string
  cancelIcon?: React.ReactNode
  /** Label shown on the confirm button while `busy`. */
  busyLabel?: string
  /** While busy the dialog can't be dismissed and both buttons are disabled. */
  busy?: boolean
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  icon,
  tone = 'brand',
  title,
  description,
  note,
  noteTone = 'info',
  confirmLabel,
  confirmIcon,
  cancelLabel = 'Cancel',
  cancelIcon,
  busyLabel,
  busy = false,
}) => {
  const handleOpenChange = (next: boolean) => {
    if (!next && busy) return
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="cd-modal"
        onPointerDownOutside={(event) => {
          if (busy) event.preventDefault()
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault()
        }}
      >
        <div className={`cd-icon cd-icon--${tone}`} aria-hidden="true">
          {icon}
        </div>

        <DialogHeader className="cd-header">
          <DialogTitle className="cd-title">{title}</DialogTitle>
          <DialogDescription className="cd-description">{description}</DialogDescription>
        </DialogHeader>

        {note ? (
          <p className={`cd-note cd-note--${noteTone}`} role="note">
            {note}
          </p>
        ) : null}

        <DialogFooter className="cd-footer">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={busy}
          >
            {cancelIcon}
            {cancelLabel}
          </Button>
          <Button
            type="button"
            className={tone === 'danger' ? 'cd-btn--danger' : 'cd-btn--brand'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (
              <>
                <Loader2 size={16} aria-hidden="true" className="cd-spinner" />
                {busyLabel ?? confirmLabel}
              </>
            ) : (
              <>
                {confirmIcon}
                {confirmLabel}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default ConfirmDialog