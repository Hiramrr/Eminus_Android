import { openExternal } from "../../core/files"
import { Icon } from "../../ui/Icon"
import { Card, List, Row, Screen, Section } from "../../ui/kit"
import "./profile.css"

export function AboutScreen() {
  return (
    <Screen title="Acerca de">
      <div className="about-brand">
        <span className="about-logo" aria-hidden="true">
          <Icon name="book" size={30} />
        </span>
        <h2 className="about-title">Eminus</h2>
        <p className="muted">Cliente nativo para Android</p>
      </div>

      <Card tone="warning">
        <p className="about-notice-title">Proyecto no oficial</p>
        <p>
          Esta aplicación es un proyecto personal independiente y no está afiliada ni respaldada por la Universidad Veracruzana.
        </p>
      </Card>

      <Section title="Cómo funciona">
        <List>
          <Row
            leading={<Icon name="network" />}
            title="Conexión directa a Eminus"
            subtitle="Se conecta a las API de eminus.uv.mx sin WebView, iframes ni servidores intermediarios."
          />
          <Row
            leading={<Icon name="id" />}
            title="Consultas de MiUV"
            subtitle="Obtiene credencial, horario y kárdex desde dsia.uv.mx y dsiapes.uv.mx sin ejecutar scripts."
          />
          <Row
            leading={<Icon name="shield" />}
            title="Privacidad en tu dispositivo"
            subtitle="Tus credenciales, marcas locales y caché viven solo en tu teléfono y se borran al cerrar sesión."
          />
        </List>
      </Section>

      <Section title="Proyecto">
        <List>
          <Row
            leading={<Icon name="code" />}
            title="Repositorio de referencia"
            subtitle="github.com/Hiramrr/Eminus_iOS"
            trailing={<Icon name="external" size={18} />}
            chevron={false}
            onPress={() => openExternal("https://github.com/Hiramrr/Eminus_iOS")}
          />
          <Row
            leading={<Icon name="mail" />}
            title="Reportar un problema"
            subtitle="Abrir issues en GitHub"
            trailing={<Icon name="external" size={18} />}
            chevron={false}
            onPress={() => openExternal("https://github.com/Hiramrr/Eminus_iOS/issues")}
          />
        </List>
      </Section>
    </Screen>
  )
}
