"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="error-page"><span>Algo não saiu como esperado</span><h1>Não foi possível abrir o caderno.</h1><p>Confira a conexão com o banco e tente novamente.</p><button onClick={retry}>Tentar outra vez</button></main>;
}
