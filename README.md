# Directory Forge

**Directory Forge** es una aplicación de escritorio moderna y rápida para organizar, crear y auditar estructuras de carpetas en flujos de trabajo de postproducción audiovisual. 

Esta aplicación ha sido reescrita desde cero utilizando **Rust**, **Tauri v2**, **React**, y **Tailwind CSS**, dejando atrás el antiguo stack de Python/Tkinter. El resultado es un ejecutable nativo, ultrarrápido y cross-platform que incluye una base de datos SQLite integrada.

---

## ✨ Características Principales

* **Estructura Estricta (3 Niveles)**: Impone una jerarquía rígida (`Categoría -> Subcategoría -> Proyecto`) asegurando que nada se pierda.
* **Sistema de Plantillas Integrado**: Ofrece pipelines por defecto (ej. *Estándar de 8 fases* o *Narrativo de 6 fases*) e incluye la posibilidad de que guardes y gestiones tus propias plantillas personalizadas.
* **Generador de Acrónimos**: Sugerencia automática de acrónimos de 5 letras a partir de los nombres de tus proyectos y chequeo automático contra colisiones en la misma categoría.
* **Auditoría de Directorios**: Escanea de forma recursiva cualquier ruta de tu disco para localizar carpetas o archivos que no cumplen con la nomenclatura oficial. Incluye opción de corrección (`Auto-Renombrado`).
* **Herramientas de Productividad**: 
  * Duplica el *esqueleto* de proyectos anteriores (sin copiar archivos pesados).
  * Genera carpetas de sesión diarias ("Hoy") dentro de proyectos existentes.
  * Análisis de estado (descubre proyectos que tengan material bruto pero les falten entregables).
* **Base de Datos Embebida**: Almacenamiento local en **SQLite** para persistir el historial de tus acciones y las plantillas que vayas creando.

---

## 🛠 Prerrequisitos para Compilar

Dado que es una aplicación Tauri, necesitas instalar tanto el entorno de Node/Frontend como la cadena de herramientas de compilación de Rust.

1. **Node.js**: (Recomendado v18+).
2. **Rust**: Instala `rustup` desde [rustup.rs](https://rustup.rs/).
3. **Dependencias del Sistema Operativo**:
   * **Windows**: Instala las Build Tools for Visual Studio 2022 (con soporte para C++).
   * **macOS**: Instala Xcode Command Line Tools (`xcode-select --install`).
   * **Linux**: Instala dependencias base (webkit2gtk, etc.). En Ubuntu/Debian:
     ```bash
     sudo apt update
     sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libssl-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev
     ```

---

## 🚀 Guía Rápida (Desarrollo)

Clona el repositorio, instala las dependencias de Node, e inicializa el entorno de desarrollo:

```bash
# 1. Clonar
git clone https://github.com/tu-usuario/directory-forge.git
cd directory-forge

# 2. Instalar dependencias del frontend (Vite/React)
npm install

# 3. Lanzar la aplicación en modo desarrollo (Hot-Reloading)
npm run tauri dev
```
*(La primera vez que ejecutes este comando, Cargo descargará y compilará todo el backend de Rust, lo que puede tardar unos minutos).*

---

## 📦 Generar el Ejecutable (Build para Producción)

Para empaquetar tu aplicación en un instalador nativo, solo tienes que ejecutar:

```bash
npm run tauri build
```

Tauri generará automáticamente los instaladores correspondientes según el sistema operativo desde el que lances el comando:

### 🪟 Windows
La compilación generará los instaladores en la carpeta `src-tauri/target/release/bundle/`:
* `directory-forge_0.1.0_x64_en-US.msi` (Instalador clásico de Windows Installer)
* `directory-forge_0.1.0_x64-setup.exe` (Instalador NSIS alternativo)
* `directory-forge.exe` (Binario crudo, ubicado en `src-tauri/target/release/`)

### 🍎 macOS
En Mac, el build arrojará los siguientes paquetes en `src-tauri/target/release/bundle/`:
* `.app` (Aplicación directa para arrastrar a Aplicaciones)
* `.dmg` (Imagen de disco instalable)
*(Nota: Para distribuir el `.dmg` públicamente en macOS modernos, considera configurar los certificados de Developer ID de Apple en Tauri).*

### 🐧 Linux
En distribuciones Linux compatibles, Tauri empaquetará los formatos por defecto:
* `.deb` (Paquete para Debian/Ubuntu)
* `.AppImage` (Ejecutable portable que funciona en casi todas las distros)

---

## 🏗 Arquitectura del Proyecto

* **`/src`**: Todo el frontend React. Interfaz dividida en `routes` (pantallas) y `components` (layouts, utilidades). El CSS corre a cargo de Tailwind.
* **`/src-tauri`**: El corazón nativo en Rust.
  * `src/domain/`: Lógica "pura" de la app (parseo de rutas, regex, sanitización), desacoplada y 100% testeable.
  * `src/commands/`: Puntos de entrada IPC (`invoke`) expuestos al frontend.
  * `src/db/`: Integración con **SQLx** para SQLite, gestión del esquema de base de datos e historial de auditoría.
* **Configuración centralizada**: Las plantillas base están inyectadas a nivel Backend (`project_commands.rs`) fusionándose con las que introduzca el usuario en SQLite.

---

## 🤝 Soporte y Contribución
Siéntete libre de forjar nuevas funcionalidades, hacer forks o reportar *Issues*. La separación estricta entre el dominio puro de Rust (`/domain`) y el puente asíncrono (`/commands`) facilita testear cualquier nueva lógica de organización de carpetas.

*(Inspirado en el pipeline estándar de post-producción audiovisual)*.
