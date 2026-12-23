import React, { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackTitle?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
  ...rest
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F5F5F5] dark:bg-neutral-800 text-neutral-400 p-4 text-center ${className}`}
        role="img"
        aria-label={alt || fallbackTitle || 'Aperçu visuel'}
      >
        <ImageIcon className="w-6 h-6 mb-1.5 opacity-60" strokeWidth={1.5} />
        {fallbackTitle ? (
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-300 line-clamp-2">
            {fallbackTitle}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      {...rest}
    />
  );
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}

export const EditorialModal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto bg-white dark:bg-[#1C1C1C] text-[#171717] dark:text-neutral-100 border border-[#E5E5E5] dark:border-neutral-800 shadow-2xl`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E5E5E5] dark:border-neutral-800">
          <div>
            <h3 id="modal-title" className="font-editorial text-2xl font-semibold leading-tight">
              {title}
            </h3>
            {subtitle ? (
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-[#171717] dark:hover:text-white border border-[#E5E5E5] dark:border-neutral-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fermer
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};
