import { useEffect } from 'react';
import gsap from 'gsap';

const useMouseParallax = (contentRef: React.RefObject<HTMLElement>) => {
  useEffect(() => {
    if (!contentRef.current) return;

    const content = contentRef.current;

    const handleMouseMove = (e: MouseEvent) => {
      const x = e.clientX - window.innerWidth / 2;
      const y = e.clientY - window.innerHeight / 2;

      const rotateY = x * 0.02;
      const rotateX = -y * 0.02;
      const posX = x * 0.01;
      const posY = y * 0.01;

      gsap.to(content, {
        rotationY: rotateY,
        rotationX: rotateX,
        x: posX,
        y: posY,
        duration: 0.02,
        ease: "power2.out"
      });
    };

    const handleMouseLeave = () => {
      gsap.to(content, {
        rotationY: 0,
        rotationX: 0,
        x: 0,
        y: 0,
        duration: 1,
        ease: "elastic.out(1, 0.02)"
      });
    };

    window.addEventListener("mousemove", handleMouseMove);
    content.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      content.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [contentRef]);
};

export { useMouseParallax };
