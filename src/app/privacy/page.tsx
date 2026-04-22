export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-bold">Política de privacidad</h1>
      <div className="space-y-4 text-text">
        <p>
          La Pizarrera guarda solo la información necesaria para funcionar como tablón
          vecinal. No vendemos ni compartimos tus datos con terceros.
        </p>

        <h2 className="mt-8 text-xl font-semibold">Qué guardamos</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Nombre, correo electrónico y teléfono que indicas al registrarte.</li>
          <li>Dirección, si decides proporcionarla (opcional).</li>
          <li>Las publicaciones que creas, con sus fotos y descripciones.</li>
          <li>Registro técnico básico (IP y fecha) para prevenir abusos.</li>
        </ul>

        <h2 className="mt-8 text-xl font-semibold">Quién lo ve</h2>
        <p>
          Tu nombre y tus publicaciones son públicos. Tu teléfono, correo y dirección solo
          se muestran a vecinos que han iniciado sesión y tienen la cuenta aprobada.
        </p>

        <h2 className="mt-8 text-xl font-semibold">Eliminar tu cuenta</h2>
        <p>
          Puedes pedir que se elimine tu cuenta y tus publicaciones escribiendo al
          administrador de la web. Conservamos un registro mínimo de las acciones administrativas
          (aprobaciones, bajas) durante el tiempo razonable necesario para la gestión del
          tablón.
        </p>

        <h2 className="mt-8 text-xl font-semibold">Contacto</h2>
        <p>
          Para cualquier consulta sobre tus datos, escribe al administrador de la web.
        </p>
      </div>
    </main>
  );
}
