import React from 'react';

interface AvatarProps {
  name: string;
  initials: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-8 w-8 text-xs',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  initials,
  avatarUrl,
  size = 'sm',
  className = '',
}) => {
  const [imgError, setImgError] = React.useState(false);

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        title={name}
        onError={() => setImgError(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full border border-[#27272A] object-cover ${className}`}
      />
    );
  }

  return (
    <span
      title={name}
      aria-label={name}
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-full border border-[#27272A] bg-[#18181B] font-medium text-[#E4E4E7] select-none ${className}`}
    >
      {initials}
    </span>
  );
};
