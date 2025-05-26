'use client';

import { useState, useEffect } from 'react';
import QRCode from 'react-qr-code';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, RefreshCw } from 'lucide-react';

interface QRCodeDisplayProps {
  sessionId: string;
  qrCode?: string;
  onRefresh: () => Promise<string>;
  onConnect: () => void;
}

export default function QRCodeDisplay({
  sessionId,
  qrCode,
  onRefresh,
  onConnect,
}: QRCodeDisplayProps) {
  const [isLoading, setIsLoading] = useState(!qrCode);
  const [code, setCode] = useState(qrCode || '');
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (!qrCode) {
      fetchQRCode();
    } else {
      setCode(qrCode);
      setIsLoading(false);
    }
  }, [qrCode]);

  const fetchQRCode = async () => {
    setIsLoading(true);
    try {
      const newCode = await onRefresh();
      setCode(newCode);
    } catch (error) {
      console.error('Error fetching QR code:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchQRCode();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader>
        <CardTitle className="text-center">Connect WhatsApp</CardTitle>
        <p className="text-center text-sm text-gray-500">
          Scan this QR code with your WhatsApp mobile app
        </p>
      </CardHeader>
      <CardContent className="flex justify-center">
        {isLoading ? (
          <div className="flex h-64 w-64 items-center justify-center rounded-lg border border-dashed">
            <Loader2 className="h-8 w-8 animate-spin text-gray-300" />
          </div>
        ) : (
          <div className="bg-white p-4 rounded-lg">
            <QRCode value={code} size={250} />
          </div>
        )}
      </CardContent>
      <CardFooter className="flex gap-2 justify-center">
        <Button
          variant="outline"
          onClick={handleRefresh}
          disabled={isRefreshing || isLoading}
        >
          {isRefreshing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Refreshing...
            </>
          ) : (
            <>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh QR
            </>
          )}
        </Button>
        <Button onClick={onConnect} disabled={isLoading || isRefreshing}>
          Connect
        </Button>
      </CardFooter>
    </Card>
  );
}