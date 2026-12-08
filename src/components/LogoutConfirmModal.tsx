import { LogOut, X } from 'lucide-react'
import React from 'react'

import ConfirmDialog from './ConfirmDialog'

interface LogoutConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

/** Asks the user to confirm before signing them out. */
const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  open,
  onOpenChange,
  onConfirm,
}) => {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      onConfirm={onConfirm}
      tone="danger"
      icon={<LogOut size={24} />}
      title="Log out?"
      description="You'll be signed out of your ThriftFinder account on this device."
      confirmLabel="Log Out"
      confirmIcon={<LogOut size={16} aria-hidden="true" />}
      cancelIcon={<X size={16} aria-hidden="true" />}
    />
  )
}

export default LogoutConfirmModal