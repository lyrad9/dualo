import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  Dialog as Root, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

/** Dualo dialog on top of shadcn/ui's Dialog: title, scrollable body, optional footer. */
export function Dialog({
  open, onClose, title, description, children, footer, wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={cn("flex max-h-[85vh] flex-col gap-0 overflow-hidden rounded-2xl p-0", wide ? "sm:max-w-2xl" : "sm:max-w-md")}
        onOpenAutoFocus={(e) => {
          // Put the cursor in the text field when there is one, not on the close button.
          const field = (e.currentTarget as HTMLElement).querySelector<HTMLInputElement>("input:not([type=hidden]), textarea");
          if (field) {
            e.preventDefault();
            field.focus();
          }
        }}
      >
        <DialogHeader className="px-5 pt-5 pb-3 pr-12 text-left">
          <DialogTitle className="text-base">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 scrollbar-thin">{children}</div>
        {footer && <DialogFooter className="border-t bg-muted/40 px-5 py-3">{footer}</DialogFooter>}
      </DialogContent>
    </Root>
  );
}
