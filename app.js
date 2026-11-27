const SUPABASE_URL = "https://kcdupghqcmjiitxsvcil.supabase.co";
const SUPABASE_KEY = "sb_publishable_V8Z5T1Npgsvb1xFvEnBT0w_vh7_oaBp";
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let productos = [];
let ventas = [];
let idEditando = null;

function $(id) {
  return document.getElementById(id);
}

function limpiar(texto) {
  return texto.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function revisarSesion() {
  const { data } = await db.auth.getSession();

  if (data.session) {
    $("acceso").hidden = true;
    $("app").hidden = false;
    cargarDatos();
  }
}

function leerAcceso() {
  const email = $("correo").value.trim();
  const password = $("contrasena").value;

  if (!email.includes("@") || password.length < 6) {
    $("mensajeAcceso").textContent = "Escribe un correo válido y una contraseña de 6 caracteres o más.";
    return null;
  }
  return { email, password };
}

async function iniciarSesion(evento) {
  evento.preventDefault();
  const datos = leerAcceso();
  if (!datos) return;

  const { error } = await db.auth.signInWithPassword(datos);

  if (error) {
    $("mensajeAcceso").textContent = "Correo o contraseña incorrectos.";
  } else {
    revisarSesion();
  }
}

async function crearCuenta() {
  const datos = leerAcceso();
  if (!datos) return;

  const { error } = await db.auth.signUp(datos);

  if (error) {
    $("mensajeAcceso").textContent = "No se pudo crear la cuenta: " + error.message;
  } else {
    revisarSesion();
  }
}

async function cerrarSesion() {
  await db.auth.signOut();
  location.reload();
}

async function cargarDatos() {
  const respuestaProductos = await db.from("productos").select("*").order("nombre");
  const respuestaVentas = await db.from("ventas").select("*, productos(nombre, talla)").order("fecha", { ascending: false });

  if (respuestaProductos.error || respuestaVentas.error) {
    alert("No se pudieron cargar los datos.");
    return;
  }

  productos = respuestaProductos.data;
  ventas = respuestaVentas.data;
  mostrarProductos();
  mostrarOpciones();
  mostrarVentas();
}

function mostrarProductos() {
  const texto = $("buscar").value.toLowerCase();
  const categoria = $("filtroCategoria").value;

  const filtrados = productos.filter((p) =>
    p.nombre.toLowerCase().includes(texto) && (categoria === "" || p.categoria === categoria)
  );

  $("listaProductos").innerHTML = filtrados.map((p) => `
    <article class="etiqueta">
      <h3>${limpiar(p.nombre)}</h3>
      <p>${p.categoria}, talla ${p.talla}</p>
      <p class="precio">$${p.precio.toFixed(2)}</p>
      <p class="${p.stock <= 3 ? "poco" : ""}">Existencias: ${p.stock}</p>
      <button class="borde" onclick="editarProducto(${p.id})">Editar</button>
      <button class="peligro" onclick="eliminarProducto(${p.id})">Eliminar</button>
    </article>
  `).join("");

  if (filtrados.length === 0) {
    $("listaProductos").innerHTML = "<p>No hay productos para mostrar.</p>";
  }
}

async function guardarProducto(evento) {
  evento.preventDefault();

  const producto = {
    nombre: $("nombre").value.trim(),
    categoria: $("categoria").value,
    talla: $("talla").value,
    precio: Number($("precio").value),
    stock: Number($("stock").value)
  };

  if (producto.nombre === "" || producto.categoria === "" || producto.talla === "") {
    $("mensajeProducto").textContent = "Completa el nombre, la categoría y la talla.";
    return;
  }
  if (producto.precio <= 0) {
    $("mensajeProducto").textContent = "El precio debe ser mayor a 0.";
    return;
  }
  if ($("stock").value === "" || !Number.isInteger(producto.stock) || producto.stock < 0) {
    $("mensajeProducto").textContent = "Las existencias deben ser un número entero de 0 o más.";
    return;
  }

  let respuesta;
  if (idEditando) {
    respuesta = await db.from("productos").update(producto).eq("id", idEditando);
  } else {
    respuesta = await db.from("productos").insert(producto);
  }

  if (respuesta.error) {
    $("mensajeProducto").textContent = "No se pudo guardar el producto.";
    return;
  }

  limpiarFormulario();
  cargarDatos();
}

function editarProducto(id) {
  const p = productos.find((producto) => producto.id === id);
  idEditando = id;
  $("nombre").value = p.nombre;
  $("categoria").value = p.categoria;
  $("talla").value = p.talla;
  $("precio").value = p.precio;
  $("stock").value = p.stock;
  $("tituloProducto").textContent = "Editar producto";
  $("tituloProducto").scrollIntoView();
}

function limpiarFormulario() {
  idEditando = null;
  $("formProducto").reset();
  $("tituloProducto").textContent = "Nuevo producto";
  $("mensajeProducto").textContent = "";
}

async function eliminarProducto(id) {
  if (!confirm("¿Eliminar este producto y sus ventas?")) return;

  const { error } = await db.from("productos").delete().eq("id", id);

  if (error) {
    alert("No se pudo eliminar el producto.");
    return;
  }
  limpiarFormulario();
  cargarDatos();
}

function mostrarOpciones() {
  const opciones = productos
    .filter((p) => p.stock > 0)
    .map((p) => `<option value="${p.id}">${limpiar(p.nombre)}, talla ${p.talla} (quedan ${p.stock})</option>`)
    .join("");

  $("producto").innerHTML = '<option value="">Elige un producto</option>' + opciones;
}

async function registrarVenta(evento) {
  evento.preventDefault();

  const producto = productos.find((p) => p.id === Number($("producto").value));
  const cantidad = Number($("cantidad").value);
  const cliente = $("cliente").value.trim();

  if (!producto || cliente === "") {
    $("mensajeVenta").textContent = "Elige un producto y escribe el nombre del cliente.";
    return;
  }
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    $("mensajeVenta").textContent = "La cantidad debe ser un número entero mayor a 0.";
    return;
  }
  if (cantidad > producto.stock) {
    $("mensajeVenta").textContent = "No hay suficientes existencias.";
    return;
  }

  const venta = {
    producto_id: producto.id,
    cliente: cliente,
    cantidad: cantidad,
    total: producto.precio * cantidad
  };

  const { error } = await db.from("ventas").insert(venta);

  if (error) {
    $("mensajeVenta").textContent = "No se pudo registrar la venta.";
    return;
  }

  const actualizacion = await db.from("productos").update({ stock: producto.stock - cantidad }).eq("id", producto.id);

  if (actualizacion.error) {
    $("mensajeVenta").textContent = "La venta se guardó, pero no se actualizaron las existencias.";
  } else {
    $("formVenta").reset();
    $("mensajeVenta").textContent = "Venta registrada.";
  }
  cargarDatos();
}

function mostrarVentas() {
  const texto = $("buscarVenta").value.toLowerCase();
  const filtradas = ventas.filter((v) => v.cliente.toLowerCase().includes(texto));
  const total = filtradas.reduce((suma, v) => suma + v.total, 0);

  $("totalVendido").textContent = "Total vendido: $" + total.toFixed(2);

  $("listaVentas").innerHTML = filtradas.map((v) => `
    <tr>
      <td>${new Date(v.fecha).toLocaleDateString("es-MX")}</td>
      <td>${limpiar(v.cliente)}</td>
      <td>${limpiar(v.productos.nombre)}, talla ${v.productos.talla}</td>
      <td>${v.cantidad}</td>
      <td>$${v.total.toFixed(2)}</td>
    </tr>
  `).join("");
}

function cambiarSeccion(seccion) {
  $("inventario").hidden = seccion !== "inventario";
  $("ventas").hidden = seccion !== "ventas";
  $("botonInventario").classList.toggle("activo", seccion === "inventario");
  $("botonVentas").classList.toggle("activo", seccion === "ventas");
}

$("formAcceso").addEventListener("submit", iniciarSesion);
$("botonRegistro").addEventListener("click", crearCuenta);
$("botonSalir").addEventListener("click", cerrarSesion);
$("botonInventario").addEventListener("click", () => cambiarSeccion("inventario"));
$("botonVentas").addEventListener("click", () => cambiarSeccion("ventas"));
$("formProducto").addEventListener("submit", guardarProducto);
$("botonCancelar").addEventListener("click", limpiarFormulario);
$("buscar").addEventListener("input", mostrarProductos);
$("filtroCategoria").addEventListener("change", mostrarProductos);
$("formVenta").addEventListener("submit", registrarVenta);
$("buscarVenta").addEventListener("input", mostrarVentas);

revisarSesion();