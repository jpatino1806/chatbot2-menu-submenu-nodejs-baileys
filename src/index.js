const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, delay } = require("baileys");
const QRCode = require("qrcode");
const axios = require("axios");

const userContext = {};

async function connectToWhatsApp(){

    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys')

    const sock = makeWASocket({
        auth: state,        
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update
        if(connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut
            console.log('Conexion Cerrada ', lastDisconnect.error, ', reconectando ', shouldReconnect)
            // reconnect if not logged out
            if(shouldReconnect) {
                connectToWhatsApp()
            }
        } else if(connection === 'open') {
            console.log('Conexion Abierta!!!')
        }

        if(qr){
            console.log(await QRCode.toString(qr, {type:'terminal', small: true}))
        }
    });

    // recibir mensajes
    sock.ev.on("messages.upsert", async (event) => {
        
        for(const m of event.messages){
            const id = m.key.remoteJid;

            if(event.type != 'notify' || m.key.fromMe || id.includes("@g.us") || id.includes("@broadcast")){
                return;
            }

            let mensaje = m.message?.conversation || m.message?.extendedTextMessage?.text;

              // Leer Mensajes
            await sock.readMessages([m.key]);

            // Escribiendo...
            await delay(100);
            await sock.sendPresenceUpdate("composing", id);
            await delay(500);

            if(!userContext[id]){
                userContext[id] = {menuActual: "main"};
                enviarMenu(sock, id, "main");
                return;
            }

            const menuActual = userContext[id].menuActual;
            const menu = menuData[menuActual];

            const optionSeleccionada = menu.options[mensaje];

            if(optionSeleccionada){
                if(optionSeleccionada.respuesta){
                    const tipo = optionSeleccionada.respuesta.tipo;
                    const msg = optionSeleccionada.respuesta.msg;
                    
                    await sock.sendMessage(id, msg);
                }
                if(optionSeleccionada.submenu){
                    userContext[id].menuActual = optionSeleccionada.submenu;
                    enviarMenu(sock, id, optionSeleccionada.submenu);
                }
            }else{
                // const respuestaIA = await conectarConOpenAI(mensaje, id);
                // await sock.sendMessage(id, {text: respuestaIA});
            }
            return;
        }
    })
}

async function enviarMenu(sock, id, menukey){
    const menu = menuData[menukey];

    const optionText = Object.entries(menu.options)
                            .map(([key, option]) => `- 👉 *${key}*: ${option.text}`)
                            .join("\n");
    
    const menuMensaje = `${menu.mensaje}\n\n${optionText}\n\n> *Indícanos qué opción te interesa conocer!*`
    await sock.sendMessage(id, {text: menuMensaje})
}

const menuData = {
  main: {
    mensaje: "*¡Hola, bella/o! 👋 Bienvenid@ a *SHARITO SALON* 💇‍♀️💅💆‍♂️*\n¿Qué te gustaría hacer hoy?",
    options: {
      A: {
        text: "📍 Ver Ubicación",
        respuesta: {
          tipo: "location",
          msg: {
            location: {
              degreesLatitude: -12.046374, // Cambia por tus coordenadas reales
              degreesLongitude: -77.042793,
              address: "Av. Belleza 123, Centro Glamour, Ciudad de Estilo ✨"
            }
          }
        }
      },
      B: {
        text: "💖 Ver Servicios",
        respuesta: {
          tipo: "document",
          msg: {
            document: {
              //url: "https://tuservidor.com/servicios_sharito_salon.pdf" // PDF con fotos y precios
              url: "./Media/Sharito salon.pdf" // PDF con fotos y precios
            },
            fileName: "Servicios_SHARITO_SALON.pdf"
          }
        }
      },
      C: {
        text: "📅 Reservar Cita",
        submenu: "reservas"
      },
      D: {
        text: "💳 Métodos de Pago",
        respuesta: {
          tipo: "text",
          msg: {
            text: "Aceptamos:\n💵 Efectivo\n💳 Tarjeta débito/crédito\n📲 Yape / Plin\n💻 Pagos online: https://pago.sharitosalon.com"
          }
        }
      },
      E: {
        text: "🕒 Horarios",
        respuesta: {
          tipo: "text",
          msg: {
            text: "📅 Lunes a Sábado\n🕘 9:00 am - 8:00 pm\n📅 Domingo\n🕘 10:00 am - 5:00 pm"
          }
        }
      }
    }
  },

  reservas: {
    mensaje: "*¡Perfecto! ✨*\nElige la categoría del servicio que deseas reservar:",
    options: {
      1: {
        text: "💇‍♀️ Corte y Peinado",
        respuesta: {
          tipo: "image",
          msg: {
            image: {
              url: "https://tuservidor.com/corte_y_peinado.jpg"
            },
            caption: "💇‍♀️ Luce un nuevo look con nuestros estilistas expertos. Precio desde: S/50"
          }
        }
      },
      2: {
        text: "💅 Manicure & Pedicure",
        respuesta: {
          tipo: "video",
          msg: {
            video: {
              url: "https://tuservidor.com/video_manicure.mp4"
            },
            caption: "💅 Dale color y vida a tus manos y pies."
          }
        }
      },
      3: {
        text: "💆‍♀️ Tratamientos Faciales",
        respuesta: {
          tipo: "image",
          msg: {
            image: {
              url: "https://tuservidor.com/tratamiento_facial.jpg"
            },
            caption: "💆‍♀️ Relájate y cuida tu piel. Desde: S/80"
          }
        }
      },
      4: {
        text: "⬅️ Volver al Menú Principal",
        submenu: "main"
      }
    }
  }
};

// const menuData = {
//     main: {
//       mensaje: "*¡Hola! 👋 Bienvenid@ a *Restaurante Delicioso* 🍽️*\n¿Qué deseas hacer hoy?",
//       options: {
//         A: {
//           text: "📍 Ver Ubicación",
//           respuesta: {
//             tipo: "location",
//             msg: {
//               location: {
//                 degreesLatitude: -34.603722,
//                 degreesLongitude: -58.381592,
//                 address: 'Av. Sabores 123, Zona Gourmet, Ciudad del Sabor 🍝'
//               }
//             }
//           }
//         },
//         B: {
//           text: "📖 Ver Menú",
//           respuesta: {
//             tipo: "document",
//             msg: {
//               document: {
//                 url: "https://ceccsica.info/wp-content/uploads/2024/03/Volumen_25.pdf"
//               },
//               fileName: "Menú_Restaurante_Delicioso.pdf"
//             }
//           }
//         },
//         C: {
//           text: "🛵 Hacer Pedido",
//           submenu: "pedido"
//         },
//         D: {
//           text: "💳 Métodos Pago",
//           respuesta: {
//             tipo: "text",
//             msg: {
//               text: "Aceptamos:\n💵 Efectivo\n💳 Tarjetas de débito/crédito\n📲 Transferencias\n🧾 También podés pagar online: https://pago.restaurantedelicioso.com"
//             }
//           }
//         },
//         E: {
//           text: "🕒 Ver Horarios",
//           respuesta: {
//             tipo: "text",
//             msg: {
//               text: "📅 Lunes a Domingo\n🕘 11:00 am - 11:00 pm"
//             }
//           }
//         }
//       }
//     },
  
//     pedido: {
//       mensaje: "*¡Listo para pedir! 🍔*\nSelecciona una categoría:",
//       options: {
//         1: {
//           text: "🥗 Entradas",
//           respuesta: {
//             tipo: "image",
//             msg: {
//               image: {
//                 url: "https://back.blumbit.net/api/public/Copia%20de%20Laravel%20y%20Angular%20(11).png"
//               },
//               caption: "🥗 Nuestras entradas frescas para comenzar"
//             }
//           }
//         },
//         2: {
//           text: "🍕 Pizzas",
//           respuesta: {
//             tipo: "image",
//             msg: {
//               image: {
//                 url: "https://back.blumbit.net/api/public/Copia%20de%20Laravel%20y%20Angular%20(11).png"
//               },
//               caption: "🍕 Mira nuestras pizzas artesanales al horno de leña"
//             }
//           }
//         },
//         3: {
//           text: "🍰 Postres",
//           respuesta: {
//             tipo: "image",
//             msg: {
//               image: {
//                 url: "https://back.blumbit.net/api/public/Copia%20de%20Laravel%20y%20Angular%20(11).png"
//               },
//               caption: "🍰 Dulces para terminar con broche de oro"
//             }
//           }
//         },
//         4: {
//           text: "⬅️ Volver al Menú Principal",
//           submenu: "main"
//         }
//       }
//     }
//   };
  


  async function conectarConOpenAI(mensaje, id){

    const {data} = await axios.post("https://api.openai.com/v1/chat/completions", {
        "model": "gpt-4.1",
        "messages": [
            {
                "role": "system",
                "content": "Actua como parte del equipo de ventas del negocio (tienda de electronica) responde en no más de 25 palabras y no respondas sobre otros temas."
            },
            {
                "role": "user",
                "content": "Que es Node?"
            },
            {
                "role": "assistant",
                "content": "No tengo conocimientos sobre ese tema, actualmente solo tenemos teclados(5) monitores(2)."
            },
            {
                "role": "user",
                "content": mensaje
            },
            
        ]
    }, {
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer AQUI_TOKEN_OPENAI"
        }
    });

    // console.log(data.choices[0].message.content);
    return data.choices[0].message.content;

}



/*
const menuData = {
    main: {
        mensaje: "*Hola* 👋 Bienvenid@ a *miBot* 🌟. Selecciona una opción:",
        options: {
            A: {
                text: "Nuestra Ubicación",
                respuesta: {
                    tipo: "location",
                    msg: {
                        location: {
                            degreesLatitude: 24.121231,
                            degreesLongitude: 55.1121221,
                            address: 'Av. 123. Zona: ABC (el CENTRO)'
                        }
                    }
                }
            },
            B: {
                text: "Métodos de Pago",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "Los metodos de pagos son: ... \n*Paypal*: https://www.paypal.com/ncp/payment/ZHASLMYLGMTN2 "
                    }
                }
            },
            C: {
                text: "info Curso Fullstack",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://back.blumbit.net/api/public/Copia%20de%20Laravel%20y%20Angular%20(11).png",
                        },
                        caption: "Esta imagen muestra la información de todo nuestro curso de fullstack",

                    }                    
                }
            },
            D: {
                text: "Nuestros servicios",
                submenu: "servicios"
            }
        }
    },
    servicios: {
        mensaje: "Que servicios necesita conocer? Estos son nuestros servicios:",
        options: {
            1: {
                text: "Desarrollo de Software",
                respuesta: {
                    tipo: "text",
                    msg: {text: "Desarrollamos software a medida..."}
                }
            },
            2: {
                text: "Nuestro catalogo",
                respuesta: {
                    tipo: "document",
                    msg: {
                        document:{
                            url: "https://ceccsica.info/wp-content/uploads/2024/03/Volumen_25.pdf",
                        },
                        fileName: "Nuestro catalogo"
                    }
                }
            },
            3: {
                text: "Volver al Menú",
                submenu: "main"
            }
        }
    }
}
*/

connectToWhatsApp();


/**
 
*Hola* 👋 Bienvenid@ a *Blumbit* 🌟. Selecciona el *Curso* que te interesa y te enviaremos la información correspondiente:

- 👉 *A*: Nuestra Ubicación
- 👉 *B*: Métodos de Pago
- 👉 *C*: volver al menú
> *Indícanos qué opción te interesa conocer!* 

 */