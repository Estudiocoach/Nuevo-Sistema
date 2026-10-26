import React from 'react';

interface LogoProps {
  className?: string;
  showText?: boolean;
  variant?: 'light' | 'dark';
}

const Logo: React.FC<LogoProps> = ({ className = "w-12 h-12", showText = false, variant = 'dark' }) => {
  const logoUrl = "https://i.ibb.co/ns0BghnP/Group-135-Photoroom.png";
  
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="relative w-full h-full flex items-center justify-center">
        <img 
          src={logoUrl} 
          alt="Estudio Coach" 
          className={`w-full h-full object-contain transition-all duration-300 ${variant === 'light' ? 'brightness-0 invert' : ''}`}
          onError={(e) => {
            // Fallback to a simple text or circle if image fails
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>
      {showText && (
        <div className="flex flex-col">
          <span className={`font-black text-xl italic leading-none ${variant === 'light' ? 'text-white' : 'text-[#0F172A]'}`}>
            COACH
          </span>
          <span className={`text-[7px] font-black uppercase tracking-[0.3em] mt-1 ${variant === 'light' ? 'text-blue-200' : 'text-blue-600'}`}>
            Portal Digital
          </span>
        </div>
      )}
    </div>
  );
};

export default Logo;
