import { useEffect } from 'react';

const PerformanceOptimizations = () => {
  useEffect(() => {
    // Only run on client-side
    if (typeof window === 'undefined') return;
    
    // Optimize images with lazy loading
    const optimizeImages = () => {
      const images = document.querySelectorAll('img[data-src]');
      const imageObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const img = entry.target as HTMLImageElement;
            img.src = img.dataset.src || '';
            img.classList.remove('lazy');
            observer.unobserve(img);
          }
        });
      });

      images.forEach(img => imageObserver.observe(img));
    };

    // Add performance monitoring
    const addPerformanceMonitoring = () => {
      // Monitor page load time
      window.addEventListener('load', () => {
        const loadTime = performance.timing.loadEventEnd - performance.timing.navigationStart;
        console.log(`Page load time: ${loadTime}ms`);
      });

      // Monitor Core Web Vitals with native APIs
      if ('PerformanceObserver' in window) {
        // LCP (Largest Contentful Paint)
        try {
          new PerformanceObserver((entryList) => {
            const entries = entryList.getEntries();
            const lastEntry = entries[entries.length - 1];
            console.log('LCP:', lastEntry.startTime);
          }).observe({ entryTypes: ['largest-contentful-paint'] });
        } catch (e) {
          console.log('LCP monitoring not supported');
        }

        // FID (First Input Delay)
        try {
          new PerformanceObserver((entryList) => {
            const entries = entryList.getEntries();
            entries.forEach((entry: any) => {
              console.log('FID:', entry.processingStart - entry.startTime);
            });
          }).observe({ entryTypes: ['first-input'] });
        } catch (e) {
          console.log('FID monitoring not supported');
        }

        // CLS (Cumulative Layout Shift)
        try {
          let clsValue = 0;
          new PerformanceObserver((entryList) => {
            const entries = entryList.getEntries();
            entries.forEach((entry: any) => {
              if (!entry.hadRecentInput) {
                clsValue += entry.value;
              }
            });
            console.log('CLS:', clsValue);
          }).observe({ entryTypes: ['layout-shift'] });
        } catch (e) {
          console.log('CLS monitoring not supported');
        }
      }
    };

    // Initialize optimizations
    optimizeImages();
    addPerformanceMonitoring();
    // Note: Service worker is registered in main.tsx to avoid duplicate registration

    // Cleanup
    return () => {
      // Cleanup any observers or listeners if needed
    };
  }, []);

  return null;
};

export default PerformanceOptimizations;
