import React from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/animate-ui/components/radix/dialog';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[340px] rounded-2xl border border-white/15 bg-[#0D0D10] p-5 text-[#F4F4F5]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-base font-semibold text-[#F4F4F5]">{title}</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-[#A1A1AA]">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-3 flex-row justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-xl border border-white/10 bg-[#16161B] px-3.5 py-2 text-xs font-medium text-[#A1A1AA] transition hover:text-[#F4F4F5]">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              destructive
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-[#F4F4F5] text-[#050507] hover:bg-white'
            }`}>
            {confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
