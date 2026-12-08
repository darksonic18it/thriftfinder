import { AlertTriangle, BadgeCheck } from 'lucide-react';
import React from 'react';

import ConfirmDialog from './ConfirmDialog';

interface MarkAsSoldModalProps {
  open: boolean;
  listingTitle: string;
  busy?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export const MarkAsSoldModal: React.FC<MarkAsSoldModalProps> = ({
  open,
  listingTitle,
  busy = false,
  onOpenChange,
  onConfirm,
}) => (
  <ConfirmDialog
    open={open}
    onOpenChange={onOpenChange}
    onConfirm={onConfirm}
    busy={busy}
    tone="brand"
    icon={<BadgeCheck size={24} />}
    title="Mark as sold?"
    description={
      <>
        Marking <strong>{listingTitle}</strong> as sold will update its status. It will no
        longer be available to buyers.
      </>
    }
    note="Any pending reservations will be cancelled and the affected buyers notified. If a confirmed reservation exists, resolve it first."
    confirmLabel="Confirm Sale"
    busyLabel="Marking as sold…"
  />
);

interface DeleteListingConfirmModalProps {
  open: boolean;
  listingTitle: string;
  hasReservations: boolean;
  busy?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export const DeleteListingConfirmModal: React.FC<DeleteListingConfirmModalProps> = ({
  open,
  listingTitle,
  hasReservations,
  busy = false,
  onOpenChange,
  onConfirm,
}) => (
  <ConfirmDialog
    open={open}
    onOpenChange={onOpenChange}
    onConfirm={onConfirm}
    busy={busy}
    tone="danger"
    icon={<AlertTriangle size={24} />}
    title="Delete this listing?"
    description={
      <>
        <strong>{listingTitle}</strong> will be permanently deleted along with all of its
        photos. This action cannot be undone.
      </>
    }
    note={
      hasReservations
        ? 'This listing has reservation history. Those reservation records will be permanently deleted too.'
        : undefined
    }
    noteTone="warning"
    confirmLabel="Delete Listing"
    busyLabel="Deleting…"
  />
);