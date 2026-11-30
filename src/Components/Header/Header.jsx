import { useEffect, useState } from "react";
import "./Header.css";
import { NavLink } from "react-router-dom";
import { FaWallet, FaListUl, FaChartPie, FaCreditCard, FaGraduationCap } from "react-icons/fa";
import { HiChevronLeft, HiChevronRight } from "react-icons/hi";

const LARGURA_ABERTA = "232px";
const LARGURA_FECHADA = "76px";
const CHAVE_STORAGE = "sidebar-aberta";

const LINKS = [
  { to: "/", rotulo: "Contas", Icone: FaListUl, end: true },
  { to: "/relatorio", rotulo: "Relatório", Icone: FaChartPie },
  { to: "/fatura", rotulo: "Fatura", Icone: FaCreditCard },
  { to: "/demonstracao-academica", rotulo: "Modo TCC", Icone: FaGraduationCap },
];

function lerEstadoInicial() {
  const salvo = localStorage.getItem(CHAVE_STORAGE);
  if (salvo !== null) return salvo === "true";
  // Sem preferência salva: abre em telas largas, recolhe em telas médias.
  return window.innerWidth >= 1100;
}

const Header = () => {
  const [sidebarAberta, setSidebarAberta] = useState(lerEstadoInicial);

  useEffect(() => {
    localStorage.setItem(CHAVE_STORAGE, String(sidebarAberta));
    document.documentElement.style.setProperty(
      "--sidebar-w",
      sidebarAberta ? LARGURA_ABERTA : LARGURA_FECHADA,
    );
  }, [sidebarAberta]);

  // Atalho Ctrl/Cmd + B, igual ao de VS Code, Notion e outros apps.
  useEffect(() => {
    function aoTeclar(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setSidebarAberta((aberta) => !aberta);
      }
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, []);

  const textoBotao = sidebarAberta ? "Recolher menu" : "Expandir menu";

  return (
    <>
      <header className="topbar-mobile">
        <span className="topbar-logo" aria-hidden="true">
          <FaWallet size={18} />
        </span>
        <span className="topbar-nome">SubTracker</span>
      </header>

      <aside className={`app-sidebar ${sidebarAberta ? "aberta" : "fechada"}`}>
        <div className="logo-area">
          <span className="logo-icone" aria-hidden="true">
            <FaWallet size={20} />
          </span>
          <span className="logo-nome">SubTracker</span>
        </div>

        <nav className="nav-links" aria-label="Principal">
          {LINKS.map(({ to, rotulo, Icone, end }) => (
            <NavLink key={to} to={to} end={end} data-rotulo={rotulo} aria-label={rotulo}>
              <Icone size={18} aria-hidden="true" />
              <span className="nav-rotulo">{rotulo}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          className="btn-sidebar"
          onClick={() => setSidebarAberta((aberta) => !aberta)}
          title={`${textoBotao} (Ctrl+B)`}
          aria-label={textoBotao}
          aria-expanded={sidebarAberta}
        >
          {sidebarAberta ? (
            <HiChevronLeft size={16} aria-hidden="true" />
          ) : (
            <HiChevronRight size={16} aria-hidden="true" />
          )}
        </button>
      </aside>
    </>
  );
};

export default Header;
