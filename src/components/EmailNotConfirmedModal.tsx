import { MailWarning } from 'lucide-react';
import React from 'react';
import './ConfirmDialog.css';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface EmailNotConfirmedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  resending: boolean;
  resent: boolean;
  resendError: string | null;
  onResend: () => void;
}

/** Auth warning shown when login fails because the email is not confirmed. */
const EmailNotConfirmedModal: React.FC<EmailNotConfirmedModalProps> = ({
  open,
  onOpenChange,
  email,
  resending,
  resent,
  resendError,
  onResend,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="cd-modal cd-modal--wide">
        <div className="cd-icon cd-icon--warning" aria-hidden="true">
          <MailWarning size={24} />
        </div>
        <DialogHeader className="cd-header">
          <DialogTitle className="cd-title">Please confirm your email</DialogTitle>
          <DialogDescription className="cd-description">
            {email ? (
              <>
                We sent a confirmation link to <strong>{email}</strong>. Please
                confirm your email before signing in.
              </>
            ) : (
              <>Please confirm your email before signing in.</>
            )}
          </DialogDescription>
        </DialogHeader>
        {resent ? (
          <div className="cd-note cd-note--success" role="status">
            Confirmation email re-sent. Please check your inbox (and spam folder).
          </div>
        ) : null}
        {resendError ? (
          <div className="cd-note cd-note--error" role="alert">
            {resendError}
          </div>
        ) : null}
        <DialogFooter className="cd-footer">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Back to Log In
          </Button>
          <Button
            type="button"
            className="cd-btn--brand"
            onClick={onResend}
            disabled={resending}
          >
            {resending ? 'Sending…' : resent ? 'Resend Again' : 'Resend Confirmation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EmailNotConfirmedModal;