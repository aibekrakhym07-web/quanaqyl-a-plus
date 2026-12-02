'use client';
import { useState } from 'react';
import { Play, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { youtubeEmbedUrl } from '@/lib/physics-theory';
import { tr } from '@/lib/i18n';
import type { Lang } from '@/lib/catalog-base';

// Opens a YouTube video in a dialog on the site instead of sending the student away.
export default function VideoButton({ url, title, lang, label, className = 'primary' }: { url: string; title: string; lang: Lang; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const embed = youtubeEmbedUrl(url);
  if (!embed) return null;
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)}><Play size={16}/>{label}</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="video-dialog" showCloseButton={false}>
        <div className="video-dialog-head"><DialogTitle>{title}</DialogTitle><button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label={tr('close', lang)}><X/></button></div>
        <div className="video-frame">{open && <iframe src={embed + '?rel=0'} title={title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>}</div>
      </DialogContent>
    </Dialog>
  </>;
}

export function VideoPending({ lang }: { lang: Lang }) {
  return <div className="video-pending"><Play size={18}/><span>{tr('videoPending', lang)}</span></div>;
}
