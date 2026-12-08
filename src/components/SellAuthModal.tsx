import { LogIn, ShoppingBag, UserPlus } from 'lucide-react'
import React from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuthGate } from '../context/AuthGateContext'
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

/**
 * Shown whenever a signed-out user tries to sell an item. Rendered once near
 * the app root; its visibility is controlled by AuthGateContext.
 */
const SellAuthModal: React.FC = () => {
  const { isSellGateOpen, closeSellGate } = useAuthGate()
  const navigate = useNavigate()

  const goTo = (path: string) => {
    closeSellGate()
    navigate(path)
  }

  return (
    <Dialog
      open={isSellGateOpen}
      onOpenChange={(open) => {
        if (!open) closeSellGate()
      }}
    >
      <DialogContent className="cd-modal cd-modal--wide">
        <div className="cd-icon cd-icon--brand" aria-hidden="true">
          <ShoppingBag size={24} />
        </div>

        <DialogHeader className="cd-header">
          <DialogTitle className="cd-title">Sign in to sell an item</DialogTitle>
          <DialogDescription className="cd-description">
            You'll need a ThriftFinder account to list something for sale. Log in if you
            already have one, or sign up it only takes a minute.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="cd-footer">
          <Button type="button" variant="outline" onClick={() => goTo('/login')}>
            <LogIn size={16} aria-hidden="true" />
            Log In
          </Button>
          <Button type="button" className="cd-btn--brand" onClick={() => goTo('/signup')}>
            <UserPlus size={16} aria-hidden="true" />
            Create Account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default SellAuthModal