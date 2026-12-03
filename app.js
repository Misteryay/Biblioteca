import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'

// 1. Conexión con tu proyecto de Supabase
const supabase = createClient(
  'https://fbqrprqntgnbbblhcrel.supabase.co',
  'sb_publishable_IUnmFWNS-2VxgcWpQJf8qg_xktKYhsB'
)

let miUsuario = null  // fila de public.usuarios de quien tiene sesión

const $ = (id) => document.getElementById(id)
const mostrarMensaje = (texto) => { $('mensaje').textContent = texto }
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// 2. Registro e inicio de sesión
$('btn-registro').onclick = async () => {
  const { error } = await supabase.auth.signUp({
    email: $('correo').value,
    password: $('contrasena').value,
    options: { data: { nombre: $('nombre').value } }
  })
  mostrarMensaje(error ? 'Error al registrarse: ' + error.message : '')
}

$('btn-login').onclick = async () => {
  const { error } = await supabase.auth.signInWithPassword({
    email: $('correo').value,
    password: $('contrasena').value
  })
  mostrarMensaje(error ? 'Error al iniciar sesión: ' + error.message : '')
}

// 3. Reaccionar cuando la sesión cambia (entrar / salir / recargar la página)
supabase.auth.onAuthStateChange((evento, sesion) => {
  setTimeout(() => actualizarSesion(sesion), 0)
})

async function actualizarSesion(sesion) {
  if (sesion) {
    const { data } = await supabase.from('usuarios').select('id, nombre').single()
    miUsuario = data
    $('sesion').innerHTML = `Hola, <b>${escapar(miUsuario?.nombre)}</b> <button id="btn-salir">Cerrar sesión</button>`
    $('btn-salir').onclick = () => supabase.auth.signOut()
    $('seccion-auth').classList.add('oculto')
    $('seccion-mis-libros').classList.remove('oculto')
    cargarMisLibros()
  } else {
    miUsuario = null
    $('sesion').innerHTML = ''
    $('seccion-auth').classList.remove('oculto')
    $('seccion-mis-libros').classList.add('oculto')
  }
  buscar()
}

// 4. Catálogo de libros
async function buscar() {
  const texto = $('busqueda').value.trim()
  let consulta = supabase.from('libros')
    .select('id, titulo, genero, link, autores(nombre)')
    .order('titulo')
    .limit(30)
  if (texto) consulta = consulta.ilike('titulo', `%${texto}%`)

  const { data, error } = await consulta
  if (error) return mostrarMensaje('Error al buscar: ' + error.message)

  $('resultados').innerHTML = data.length ? data.map(libro => `
    <div class="libro">
      <div>
        <b>${escapar(libro.titulo)}</b><br>
        ${escapar(libro.autores?.nombre)} · ${escapar(libro.genero)}
      </div>
      <div>
        <a href="${escapar(libro.link)}" target="_blank">Abrir</a>
        ${miUsuario ? `<button data-inscribir="${libro.id}">Inscribir</button>` : ''}
      </div>
    </div>`).join('') : '<p>No se encontraron libros.</p>'
}
$('btn-buscar').onclick = buscar
$('busqueda').onkeydown = (e) => { if (e.key === 'Enter') buscar() }

// 5. Mis libros
async function cargarMisLibros() {
  const { data, error } = await supabase.from('libros_inscritos')
    .select('id, libros(titulo, link, autores(nombre))')
  if (error) return mostrarMensaje('Error: ' + error.message)

  $('mis-libros').innerHTML = data.length ? data.map(i => `
    <div class="libro">
      <div><b>${escapar(i.libros.titulo)}</b><br>${escapar(i.libros.autores?.nombre)}</div>
      <div>
        <a href="${escapar(i.libros.link)}" target="_blank">Abrir</a>
        <button data-quitar="${i.id}">Quitar</button>
      </div>
    </div>`).join('') : '<p>Aún no has inscrito libros.</p>'
}

// 6. Botones "Inscribir" y "Quitar"
document.body.addEventListener('click', async (e) => {
  const idLibro = e.target.dataset.inscribir
  const idInscrito = e.target.dataset.quitar

  if (idLibro) {
    const { error } = await supabase.from('libros_inscritos')
      .insert({ fk_usuarios: miUsuario.id, fk_libros: Number(idLibro) })
    if (error) mostrarMensaje(error.code === '23505' ? 'Ya tienes ese libro inscrito.' : 'Error: ' + error.message)
    else mostrarMensaje('')
    cargarMisLibros()
  }
  if (idInscrito) {
    await supabase.from('libros_inscritos').delete().eq('id', Number(idInscrito))
    cargarMisLibros()
  }
})


// 7. Consultas predefinidas de autores
function mostrarAutores(sql, data, error) {
  $('sql-ejecutado').textContent = sql
  if (error) return mostrarMensaje('Error en la consulta: ' + error.message)
  mostrarMensaje('')
  if (!data.length) {
    $('resultados-autores').innerHTML = '<p>Sin resultados.</p>'
    return
  }
  $('resultados-autores').innerHTML = `
    <p>${data.length} autor(es) encontrado(s)</p>
    <table>
      <tr><th>ID</th><th>Nombre</th><th>Nacimiento</th><th>Nacionalidad</th></tr>
      ${data.map(a => `
        <tr>
          <td>${a.id_autor}</td>
          <td>${escapar(a.nombre)}</td>
          <td>${escapar(a.nacimiento)}</td>
          <td>${escapar(a.nacionalidad)}</td>
        </tr>`).join('')}
    </table>`
}

// Consulta 1: por nombre
$('btn-c1').onclick = async () => {
  const nombre = $('c1-nombre').value.trim()
  const { data, error } = await supabase.from('autores')
    .select('*')
    .ilike('nombre', `%${nombre}%`)
  mostrarAutores(`SELECT *\nFROM autores\nWHERE nombre ILIKE '%${nombre}%';`, data, error)
}

// Consulta 2: nacidos en un año
$('btn-c2').onclick = async () => {
  const anio = Number($('c2-anio').value)
  if (!anio) return mostrarMensaje('Escribe un año.')
  const { data, error } = await supabase.from('autores')
    .select('*')
    .eq('nacimiento', anio)
  mostrarAutores(`SELECT *\nFROM autores\nWHERE nacimiento = ${anio};`, data, error)
}

// Consulta 3: nacidos entre dos años
$('btn-c3').onclick = async () => {
  const desde = Number($('c3-desde').value)
  const hasta = Number($('c3-hasta').value)
  if (!desde || !hasta) return mostrarMensaje('Escribe los dos años.')
  const { data, error } = await supabase.from('autores')
    .select('*')
    .gte('nacimiento', desde)
    .lte('nacimiento', hasta)
    .order('nacimiento', { ascending: true })
  mostrarAutores(`SELECT *\nFROM autores\nWHERE nacimiento BETWEEN ${desde} AND ${hasta}\nORDER BY nacimiento ASC;`, data, error)
}

// Consulta 4: autores de libros cuyo título contiene una palabra
$('btn-c4').onclick = async () => {
  const palabra = $('c4-palabra').value.trim()
  const { data, error } = await supabase.from('autores')
    .select('*, libros!inner(titulo)')
    .ilike('libros.titulo', `%${palabra}%`)
  mostrarAutores(`SELECT DISTINCT a.*\nFROM autores a\nINNER JOIN libros l ON a.id_autor = l.fk_autor\nWHERE l.titulo ILIKE '%${palabra}%';`, data, error)
}


// 8. Consultas predefinidas de libros
function mostrarLibros(sql, data, error, conAutor) {
  $('sql-ejecutado').textContent = sql
  if (error) return mostrarMensaje('Error en la consulta: ' + error.message)
  mostrarMensaje('')
  if (!data.length) {
    $('resultados-autores').innerHTML = '<p>Sin resultados.</p>'
    return
  }
  $('resultados-autores').innerHTML = `
    <p>${data.length} libro(s) encontrado(s)</p>
    <table>
      <tr>
        <th>ID</th><th>Título</th>${conAutor ? '<th>Autor</th>' : ''}<th>Género</th><th>Año</th>
        ${conAutor ? '' : '<th>Descripción</th>'}<th>Link</th>
      </tr>
      ${data.map(l => `
        <tr>
          <td>${l.id}</td>
          <td>${escapar(l.titulo)}</td>
          ${conAutor ? `<td>${escapar(l.autores?.nombre)}</td>` : ''}
          <td>${escapar(l.genero)}</td>
          <td>${escapar(l.anio_publicacion)}</td>
          ${conAutor ? '' : `<td>${escapar(l.descripcion)}</td>`}
          <td><a href="${escapar(l.link)}" target="_blank">Abrir</a></td>
        </tr>`).join('')}
    </table>`
}

// Consulta 5: libros por género
$('btn-c5').onclick = async () => {
  const genero = $('c5-genero').value.trim()
  const { data, error } = await supabase.from('libros')
    .select('id, titulo, genero, anio_publicacion, descripcion, link')
    .ilike('genero', `%${genero}%`)
  mostrarLibros(`SELECT l.id, l.titulo, l.genero, l.anio_publicacion, l.descripcion, l.link\nFROM libros l\nWHERE l.genero ILIKE '%${genero}%';`, data, error, false)
}

// Consulta 6: libros de un autor
$('btn-c6').onclick = async () => {
  const autor = $('c6-autor').value.trim()
  const { data, error } = await supabase.from('libros')
    .select('id, titulo, genero, anio_publicacion, link, autores!inner(nombre)')
    .ilike('autores.nombre', `%${autor}%`)
  mostrarLibros(`SELECT l.id, l.titulo, a.nombre AS autor, l.genero, l.anio_publicacion, l.link\nFROM libros l\nINNER JOIN autores a ON l.fk_autor = a.id_autor\nWHERE a.nombre ILIKE '%${autor}%';`, data, error, true)
}
