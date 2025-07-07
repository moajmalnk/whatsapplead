import React, { memo, useState } from 'react';
import { Image, Video, FileText, Mic, Download, ExternalLink, AlertCircle } from 'lucide-react';
import {getMedia} from '@/lib/api';

interface Message {
  id: number;
  message_id: string;
  body: string;
  type: string;
  media_path: string | null;
  from_me: number;
}

interface MediaContentProps {
  message: Message;
  isFromMe: boolean;
  onModalImage: (url: string) => void;
}


export const MediaContent = memo(({ message, isFromMe, onModalImage }: MediaContentProps) => {
  const [mediaError, setMediaError] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(true);

  if (!message.media_path) {
    return <p className="whitespace-pre-wrap">{message.body}</p>;
  }

  let mediaUrl: string;
  try {
    mediaUrl = getMedia(message.media_path);
  } catch (error) {
    console.error('Error generating media URL:', error);
    return (
      <div className="flex items-center gap-2 p-2 bg-red-50 rounded-lg">
        <AlertCircle className="w-4 h-4 text-red-500" />
        <span className="text-sm text-red-700">Media unavailable</span>
        {message.body && <p className="mt-1">{message.body}</p>}
      </div>
    );
  }

  const handleMediaError = () => {
    setMediaError(true);
    setMediaLoading(false);
  };

  const handleMediaLoad = () => {
    setMediaLoading(false);
  };

  const MediaErrorFallback = ({ type, fileName }: { type: string; fileName?: string }) => (
    <div className={`flex items-center justify-between p-3 rounded-lg ${
      isFromMe ? 'bg-green-600' : 'bg-gray-100'
    }`}>
      <div className="flex items-center gap-2">
        <AlertCircle className={`w-4 h-4 ${isFromMe ? 'text-green-100' : 'text-gray-400'}`} />
        <span className={`text-sm ${isFromMe ? 'text-green-100' : 'text-gray-600'}`}>
          {fileName || `${type} unavailable`}
        </span>
      </div>
      <button 
        onClick={() => window.open(mediaUrl, '_blank')}
        className={`flex items-center gap-1 text-sm underline ${
          isFromMe ? 'text-green-100 hover:text-white' : 'text-blue-600 hover:text-blue-800'
        }`}
      >
        <ExternalLink className="w-3 h-3" />
        Open
      </button>
    </div>
  );

  // Image content
  if (message.type === 'image') {
    return (
      <div className="space-y-2">
        <div className={`flex items-center gap-2 text-sm ${isFromMe ? 'text-green-100' : 'text-blue-600'}`}>
          <Image className="w-4 h-4" />
          <span>Image</span>
        </div>
        
        {mediaError ? (
          <MediaErrorFallback type="Image" />
        ) : (
          <div className="relative max-w-xs">
            {mediaLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-200 rounded-lg">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              </div>
            )}
            <img 
              src={mediaUrl}
              alt="Shared image"
              className="rounded-lg max-w-full h-auto cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => onModalImage(mediaUrl)}
              onError={handleMediaError}
              onLoad={handleMediaLoad}
              style={{ display: mediaError ? 'none' : 'block' }}
            />
          </div>
        )}
        
        {message.body && (
          <p className="text-sm mt-2 whitespace-pre-wrap">{message.body}</p>
        )}
      </div>
    );
  }

  // Video content
  if (message.type === 'video') {
    return (
      <div className="space-y-2">
        <div className={`flex items-center gap-2 text-sm ${isFromMe ? 'text-green-100' : 'text-purple-600'}`}>
          <Video className="w-4 h-4" />
          <span>Video</span>
        </div>
        
        {mediaError ? (
          <MediaErrorFallback type="Video" />
        ) : (
          <div className="max-w-xs">
            <video 
              src={mediaUrl}
              controls
              className="rounded-lg max-w-full h-auto"
              preload="metadata"
              onError={handleMediaError}
              onLoadedMetadata={handleMediaLoad}
              style={{ display: mediaError ? 'none' : 'block' }}
            >
              Your browser does not support the video tag.
            </video>
          </div>
        )}
        
        {message.body && (
          <p className="text-sm mt-2 whitespace-pre-wrap">{message.body}</p>
        )}
      </div>
    );
  }

  // Audio/Voice message content
  if (message.type === 'ptt') {
    return (
      <div className="space-y-2">
        <div className={`flex items-center gap-2 text-sm ${isFromMe ? 'text-green-100' : 'text-green-600'}`}>
          <Mic className="w-4 h-4" />
          <span>Voice Message</span>
        </div>
        
        {mediaError ? (
          <MediaErrorFallback type="Voice message" />
        ) : (
          <div className="max-w-xs">
            <audio 
              src={mediaUrl}
              controls
              className="w-full"
              preload="metadata"
              onError={handleMediaError}
              onLoadedMetadata={handleMediaLoad}
              style={{ display: mediaError ? 'none' : 'block' }}
            >
              Your browser does not support the audio tag.
            </audio>
          </div>
        )}
        
        {message.body && (
          <p className="text-sm mt-2 whitespace-pre-wrap">{message.body}</p>
        )}
      </div>
    );
  }

  // Document content
  if (message.type === 'document') {
    const fileName = message.media_path.split('/').pop() || 'Document';
    const fileExtension = fileName.split('.').pop()?.toLowerCase();
    const isPdf = fileExtension === 'pdf';
    
    return (
      <div className="space-y-2">
        <div className={`flex items-center gap-2 text-sm ${isFromMe ? 'text-green-100' : 'text-orange-600'}`}>
          <FileText className="w-4 h-4" />
          <span>Document</span>
        </div>
        
        {mediaError ? (
          <MediaErrorFallback type="Document" fileName={fileName} />
        ) : (
          <div className="max-w-md">
            {isPdf ? (
              <div className="space-y-2">
                <embed
                  src={mediaUrl}
                  type="application/pdf"
                  className="w-full h-64 rounded-lg border"
                  onError={handleMediaError}
                  style={{ display: mediaError ? 'none' : 'block' }}
                />
                <div className={`flex items-center justify-between p-2 rounded-lg ${
                  isFromMe ? 'bg-green-600' : 'bg-gray-100'
                }`}>
                  <span className={`text-sm ${isFromMe ? 'text-green-100' : 'text-gray-600'}`}>
                    {fileName}
                  </span>
                  <button 
                    onClick={() => window.open(mediaUrl, '_blank')}
                    className={`flex items-center gap-1 text-sm underline ${
                      isFromMe ? 'text-green-100 hover:text-white' : 'text-blue-600 hover:text-blue-800'
                    }`}
                  >
                    <Download className="w-3 h-3" />
                    Open
                  </button>
                </div>
              </div>
            ) : (
              <div className={`flex items-center justify-between p-3 rounded-lg ${
                isFromMe ? 'bg-green-600' : 'bg-gray-100'
              }`}>
                <div className="flex items-center gap-2">
                  <FileText className={`w-4 h-4 ${isFromMe ? 'text-green-100' : 'text-gray-400'}`} />
                  <span className={`text-sm ${isFromMe ? 'text-green-100' : 'text-gray-600'}`}>
                    {fileName}
                  </span>
                </div>
                <button 
                  onClick={() => window.open(mediaUrl, '_blank')}
                  className={`flex items-center gap-1 text-sm underline ${
                    isFromMe ? 'text-green-100 hover:text-white' : 'text-blue-600 hover:text-blue-800'
                  }`}
                >
                  <Download className="w-3 h-3" />
                  Download
                </button>
              </div>
            )}
          </div>
        )}
        
        {message.body && (
          <p className="text-sm mt-2 whitespace-pre-wrap">{message.body}</p>
        )}
      </div>
    );
  }

  // Fallback for unknown media types
  return (
    <div className="space-y-2">
      <div className={`flex items-center gap-2 text-sm ${isFromMe ? 'text-green-100' : 'text-gray-600'}`}>
        <span>📎 Media ({message.type})</span>
        <button 
          onClick={() => window.open(mediaUrl, '_blank')}
          className={`underline ${isFromMe ? 'text-green-100 hover:text-white' : 'text-blue-600 hover:text-blue-800'}`}
        >
          Open
        </button>
      </div>
      {message.body && <p className="whitespace-pre-wrap">{message.body}</p>}
    </div>
  );
});

MediaContent.displayName = 'MediaContent';