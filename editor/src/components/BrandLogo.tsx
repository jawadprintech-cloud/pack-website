/** Pack Legacy logo (public/logo.webp). */
export function BrandLogo({ className }: { className?: string }) {
  return <img className={className} src={`${import.meta.env.BASE_URL}logo.webp`} alt="Pack Legacy" />;
}
