type StoreLogoProps = {
  name: string;
  logo?: string | null;
};

export function StoreLogo({ name, logo }: StoreLogoProps) {
  if (logo) return <img className="store-logo" src={logo} alt={`Logo de ${name}`} />;

  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase('pt-BR') ?? '?';
  return <span className="store-logo store-logo-fallback" aria-hidden="true">{initial}</span>;
}
