import React, { memo } from 'react';
import { X, Download, ExternalLink } from 'lucide-react';

interface ImageModalProps {
  imageUrl: string;
  onClose: () => void;
}

export const ImageModal = memo(({ imageUrl, onClose }: ImageModalProps) => {
  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = 'image.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50"
      onClick={handleBackdropClick}
    >
      <div className="relative max-w-4xl max-h-[90vh] w-full mx-4">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 bg-black bg-opacity-50 rounded-full text-white hover:bg-opacity-75 transition-all z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Action buttons */}
        <div className="absolute top-4 left-4 flex gap-2 z-10">
          <button
            onClick={handleDownload}
            className="p-2 bg-black bg-opacity-50 rounded-full text-white hover:bg-opacity-75 transition-all"
          >
            <Download className="w-5 h-5" />
          </button>
          <button
            onClick={() => window.open(imageUrl, '_blank')}
            className="p-2 bg-black bg-opacity-50 rounded-full text-white hover:bg-opacity-75 transition-all"
          >
            <ExternalLink className="w-5 h-5" />
          </button>
        </div>

        {/* Image */}
        <img 
          src={imageUrl} 
          alt="Full size image" 
          className="w-full h-full object-contain rounded-lg"
        />
      </div>
    </div>
  );
});

ImageModal.displayName = 'ImageModal';