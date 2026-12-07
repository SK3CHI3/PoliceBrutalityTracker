import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Case } from '@/types';
import { CaseBody, CaseHeading } from '@/components/CaseDetail';

interface CaseModalProps {
  case: Case;
  onClose: () => void;
}

const CaseModal = ({ case: c, onClose }: CaseModalProps) => (
  <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <Dialog.Content
        aria-describedby={undefined}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-lg bg-card text-ink shadow-2xl focus:outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-6 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90vh] sm:w-[min(46rem,calc(100vw-3rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg sm:data-[state=open]:slide-in-from-bottom-2"
      >
        <div className="flex items-start gap-4 border-b border-line px-5 pb-5 pt-5 sm:px-8 sm:pt-7">
          <div className="min-w-0 flex-1">
            <Dialog.Title asChild>
              <div>
                <CaseHeading c={c} />
              </div>
            </Dialog.Title>
          </div>
          <Dialog.Close
            aria-label="Close case"
            className="-mr-2 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-secondary hover:text-ink"
          >
            <X className="h-5 w-5" />
          </Dialog.Close>
        </div>
        <div className="modal-scroll custom-scrollbar flex-1 overflow-y-auto px-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
          <CaseBody c={c} />
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

export default CaseModal;
