<!-- Frozen compatibility fixture: original MOVEN v0.3.0 exportMarkdown from work/moven-v03/src/data-transfer.js.
Exporter SHA-256: 85c43f71fe45800de938a42ae85cedabb0c002c3cc0ca2154736b43bd93dd7df
Generated once on 2026-12-04 using work/generate-moven-v03-fixture.mjs.
All records are fabricated test data; no personal information or live app state was read.
Only this provenance comment was prepended; the original exporter output follows unchanged. -->

# MOVEN · Respaldo completo

Exportado: 2026-12-03T12:00:00.000Z

Este documento incluye todos los registros, identificadores, historiales y ajustes. Conserva el bloque JSON completo para importarlo en MOVEN.

## Movimientos

- **1:** 
  - **id:** v3-income
  - **type:** income
  - **cents:** 25000
  - **currency:** USD
  - **category:** Trabajo
  - **categoryId:** v3-income-category
  - **accountId:** v3-bank
  - **date:** 2026-12-01
  - **memo:** Ingreso ficticio
- **2:** 
  - **id:** v3-card-purchase
  - **type:** expense
  - **cents:** 1234
  - **currency:** USD
  - **category:** Compras
  - **categoryId:** v3-expense-category
  - **subcategoryId:** v3-grocery
  - **subcategory:** Supermercado
  - **accountId:** v3-card
  - **date:** 2026-12-02
  - **memo:** Compra ficticia
- **3:** 
  - **id:** v3-bank-purchase
  - **type:** expense
  - **cents:** 350
  - **currency:** USD
  - **category:** Compras
  - **categoryId:** v3-expense-category
  - **accountId:** v3-bank
  - **date:** 2026-12-02
  - **memo:** 
- **4:** 
  - **id:** v3-eur-purchase
  - **type:** expense
  - **cents:** 100
  - **currency:** EUR
  - **category:** Compras
  - **categoryId:** v3-expense-category
  - **accountId:** v3-euro
  - **date:** 2026-12-02
  - **memo:** Otra moneda

## Presupuestos

- **1:** 
  - **id:** v3-budget
  - **month:** 2026-12
  - **category:** Compras
  - **categoryId:** v3-expense-category
  - **subcategoryId:** v3-grocery
  - **subcategory:** Supermercado
  - **limit:** 15000
  - **currency:** USD

## Notas

- **1:** 
  - **id:** v3-note
  - **title:** Ideas de prueba ñ 🙂
  - **content:** Nota ficticia con etiquetas.<br>Conservar este texto y el símbolo +.<br>\`\`\`<br>Markdown dentro de una nota.<br>\`\`\`
  - **tags:** 
    - **1:** Personal
    - **2:** Ideas
  - **updatedAt:** 2026-12-03T12:00:00.000Z

## Rutinas

- **1:** 
  - **id:** v3-routine
  - **title:** Mi rutina de prueba
  - **date:** 2026-12-05
  - **time:** 18:00
  - **exercises:** 
    - **1:** 
      - **exerciseId:** bench-press
      - **name:** Press de banca
      - **sets:** 3
    - **2:** 
      - **exerciseId:** v3-custom-row
      - **name:** Mi remo
      - **sets:** 2

## Entrenamientos

- **1:** 
  - **id:** v3-session
  - **routineId:** v3-routine
  - **title:** Sesión histórica
  - **date:** 2026-12-02
  - **exercises:** 
    - **1:** 
      - **exerciseId:** bench-press
      - **name:** Press de banca histórico
      - **sets:** 
        - **1:** 
          - **kg:** 25.5
          - **reps:** 10
        - **2:** 
          - **kg:** 27.5
          - **reps:** 8
    - **2:** 
      - **exerciseId:** v3-custom-row
      - **name:** Mi remo histórico
      - **sets:** 
        - **1:** 
          - **kg:** 17.5
          - **reps:** 12

## Comidas

- **1:** 
  - **title:** Tazón de prueba
  - **foods:** 
    - **1:** 
      - **name:** Arroz cocido
      - **portion:** 100 g
      - **foodId:** rice-cooked
      - **grams:** 100
      - **estimatedNutrients:** 
        - **calories:** 130
        - **protein:** 2.7
        - **carbs:** 28
        - **fat:** 0.3
    - **2:** 
      - **name:** Ingrediente manual
      - **portion:** 1 porción
  - **nutrients:** 
    - **calories:** 250
    - **protein:** 10
    - **carbs:** 35
    - **fat:** 6
  - **nutrientMode:** manual
  - **manualNutrients:** 
    - **calories:** 250
    - **protein:** 10
    - **carbs:** 35
    - **fat:** 6
  - **nutrientComplete:** false
  - **nutrientCoverage:** 0.5
  - **id:** v3-meal
  - **date:** 2026-12-03
  - **time:** 13:15
  - **consumed:** true

## Recetas

- **1:** 
  - **title:** Tazón de prueba
  - **foods:** 
    - **1:** 
      - **name:** Arroz cocido
      - **portion:** 100 g
      - **foodId:** rice-cooked
      - **grams:** 100
      - **estimatedNutrients:** 
        - **calories:** 130
        - **protein:** 2.7
        - **carbs:** 28
        - **fat:** 0.3
    - **2:** 
      - **name:** Ingrediente manual
      - **portion:** 1 porción
  - **nutrients:** 
    - **calories:** 250
    - **protein:** 10
    - **carbs:** 35
    - **fat:** 6
  - **nutrientMode:** manual
  - **manualNutrients:** 
    - **calories:** 250
    - **protein:** 10
    - **carbs:** 35
    - **fat:** 6
  - **nutrientComplete:** false
  - **nutrientCoverage:** 0.5
  - **id:** v3-recipe

## Recordatorios

- **1:** 
  - **id:** v3-reminder-done
  - **title:** Pendiente de prueba completado
  - **date:** 2026-12-01
  - **time:** 16:00
  - **completed:** true
- **2:** 
  - **id:** v3-reminder-next
  - **title:** Pendiente futuro de prueba
  - **date:** 2026-12-06
  - **time:** 09:30
  - **completed:** false

## Hábitos

- **1:** 
  - **id:** v3-water
  - **title:** Agua de prueba
  - **target:** 2
  - **unit:** L
  - **step:** 0.25
  - **history:** 
    - **1:** 2026-12-01
  - **logs:** 
    - **2026-12-01:** 
      - **value:** 2
      - **target:** 2
      - **unit:** L
    - **2026-12-02:** 
      - **value:** 1
      - **target:** 2
      - **unit:** L
- **2:** 
  - **id:** v3-legacy-habit
  - **title:** Leer de prueba
  - **history:** 
    - **1:** 2026-11-30

## Medicación

- **1:** 
  - **id:** v3-med
  - **schedules:** 
    - **1:** 
      - **start:** 2026-11-01
      - **name:** Crema de prueba
      - **dose:** Según instrucciones registradas
      - **medicationType:** cream
      - **times:** 
        - **1:** 08:00
    - **2:** 
      - **start:** 2026-12-01
      - **name:** Pastilla de prueba
      - **dose:** Según instrucciones registradas
      - **medicationType:** pill
      - **times:** 
        - **1:** 09:00
        - **2:** 21:00

## Historial de tomas

- **v3-med\|2026-11-30\|08:00:** taken
- **v3-med\|2026-12-01\|09:00:** taken
- **v3-med\|2026-12-01\|21:00:** omitted
- **v3-med\|2026-12-02\|09:00:** pending

## Eventos

- **1:** 
  - **id:** v3-event
  - **title:** Cumpleaños ficticio
  - **notes:** Evento de prueba, sin datos personales.
  - **date:** 2026-12-10
  - **time:** 
  - **important:** true

## Ajustes

- **theme:** dark
- **language:** en
- **currency:** USD
- **weekStartsOn:** 0
- **monthStartsOn:** 15
- **calendarView:** agenda
- **calendarSort:** type
- **homeOrder:** 
  - **1:** money
  - **2:** attention
  - **3:** progress
  - **4:** agenda
  - **5:** gym
  - **6:** nutrition
  - **7:** fit
  - **8:** completed
- **hiddenHomeSections:** 
  - **1:** fit
- **notifications:** 
  - **enabled:** true
  - **reminders:** true
  - **medication:** true
  - **capture:** true
  - **captureTime:** 20:30
- **widget:** 
  - **showBalance:** true
  - **showHabits:** true
  - **showReminder:** true
  - **showMedication:** true
  - **showActivity:** false

## Cuentas

- **1:** 
  - **id:** v3-bank
  - **name:** Banco de prueba
  - **currency:** USD
  - **type:** bank
  - **openingBalanceCents:** 100000
  - **archived:** false
- **2:** 
  - **id:** v3-card
  - **name:** Tarjeta de prueba
  - **currency:** USD
  - **type:** credit
  - **openingBalanceCents:** -30000
  - **archived:** false
- **3:** 
  - **id:** v3-cash
  - **name:** Efectivo de prueba
  - **currency:** USD
  - **type:** cash
  - **openingBalanceCents:** 5000
  - **archived:** false
- **4:** 
  - **id:** v3-euro
  - **name:** Cuenta euros de prueba
  - **currency:** EUR
  - **type:** bank
  - **openingBalanceCents:** 2000
  - **archived:** false

## Categorías de dinero

- **1:** 
  - **id:** v3-income-category
  - **name:** Trabajo
  - **type:** income
  - **subcategories:** []
  - **archived:** false
- **2:** 
  - **id:** v3-expense-category
  - **name:** Compras
  - **type:** expense
  - **subcategories:** 
    - **1:** 
      - **id:** v3-grocery
      - **name:** Supermercado
      - **archived:** false
    - **2:** 
      - **id:** v3-archived-sub
      - **name:** Anterior
      - **archived:** true
  - **archived:** false

## Ajustes de saldo

- **1:** 
  - **id:** v3-bank-adjustment
  - **accountId:** v3-bank
  - **deltaCents:** -25
  - **date:** 2026-12-02
  - **memo:** Conciliación ficticia
- **2:** 
  - **id:** v3-card-adjustment
  - **accountId:** v3-card
  - **deltaCents:** 100
  - **date:** 2026-12-02
  - **memo:** Ajuste ficticio

## Transferencias

- **1:** 
  - **id:** v3-card-payment
  - **fromAccountId:** v3-bank
  - **toAccountId:** v3-card
  - **fromCents:** 5000
  - **toCents:** 5000
  - **date:** 2026-12-03
  - **memo:** Pago ficticio
- **2:** 
  - **id:** v3-cash-transfer
  - **fromAccountId:** v3-bank
  - **toAccountId:** v3-cash
  - **fromCents:** 1000
  - **toCents:** 1000
  - **date:** 2026-12-03
  - **memo:** 

## Ejercicios personales

- **1:** 
  - **id:** v3-custom-row
  - **name:** Mi remo
  - **muscle:** Espalda
  - **pattern:** row

## Perfil de nutrición

- **mode:** manual
- **manualCalories:** 2000
- **age:** 25
- **weightKg:** 70
- **heightCm:** 170
- **sex:** male
- **activity:** 1.6
- **deficitPercent:** 10
- **pregnant:** false
- **breastfeeding:** false

## Datos para restaurar en MOVEN

<!-- moven-backup:2 -->
````moven-backup-json
{
  "format": "moven-backup",
  "schemaVersion": 2,
  "exportedAt": "2026-12-03T12:00:00.000Z",
  "state": {
    "movements": [
      {
        "id": "v3-income",
        "type": "income",
        "cents": 25000,
        "currency": "USD",
        "category": "Trabajo",
        "categoryId": "v3-income-category",
        "accountId": "v3-bank",
        "date": "2026-12-01",
        "memo": "Ingreso ficticio"
      },
      {
        "id": "v3-card-purchase",
        "type": "expense",
        "cents": 1234,
        "currency": "USD",
        "category": "Compras",
        "categoryId": "v3-expense-category",
        "subcategoryId": "v3-grocery",
        "subcategory": "Supermercado",
        "accountId": "v3-card",
        "date": "2026-12-02",
        "memo": "Compra ficticia"
      },
      {
        "id": "v3-bank-purchase",
        "type": "expense",
        "cents": 350,
        "currency": "USD",
        "category": "Compras",
        "categoryId": "v3-expense-category",
        "accountId": "v3-bank",
        "date": "2026-12-02",
        "memo": ""
      },
      {
        "id": "v3-eur-purchase",
        "type": "expense",
        "cents": 100,
        "currency": "EUR",
        "category": "Compras",
        "categoryId": "v3-expense-category",
        "accountId": "v3-euro",
        "date": "2026-12-02",
        "memo": "Otra moneda"
      }
    ],
    "budgets": [
      {
        "id": "v3-budget",
        "month": "2026-12",
        "category": "Compras",
        "categoryId": "v3-expense-category",
        "subcategoryId": "v3-grocery",
        "subcategory": "Supermercado",
        "limit": 15000,
        "currency": "USD"
      }
    ],
    "notes": [
      {
        "id": "v3-note",
        "title": "Ideas de prueba ñ 🙂",
        "content": "Nota ficticia con etiquetas.\nConservar este texto y el símbolo +.\n```\nMarkdown dentro de una nota.\n```",
        "tags": [
          "Personal",
          "Ideas"
        ],
        "updatedAt": "2026-12-03T12:00:00.000Z"
      }
    ],
    "routines": [
      {
        "id": "v3-routine",
        "title": "Mi rutina de prueba",
        "date": "2026-12-05",
        "time": "18:00",
        "exercises": [
          {
            "exerciseId": "bench-press",
            "name": "Press de banca",
            "sets": 3
          },
          {
            "exerciseId": "v3-custom-row",
            "name": "Mi remo",
            "sets": 2
          }
        ]
      }
    ],
    "sessions": [
      {
        "id": "v3-session",
        "routineId": "v3-routine",
        "title": "Sesión histórica",
        "date": "2026-12-02",
        "exercises": [
          {
            "exerciseId": "bench-press",
            "name": "Press de banca histórico",
            "sets": [
              {
                "kg": 25.5,
                "reps": 10
              },
              {
                "kg": 27.5,
                "reps": 8
              }
            ]
          },
          {
            "exerciseId": "v3-custom-row",
            "name": "Mi remo histórico",
            "sets": [
              {
                "kg": 17.5,
                "reps": 12
              }
            ]
          }
        ]
      }
    ],
    "meals": [
      {
        "title": "Tazón de prueba",
        "foods": [
          {
            "name": "Arroz cocido",
            "portion": "100 g",
            "foodId": "rice-cooked",
            "grams": 100,
            "estimatedNutrients": {
              "calories": 130,
              "protein": 2.7,
              "carbs": 28,
              "fat": 0.3
            }
          },
          {
            "name": "Ingrediente manual",
            "portion": "1 porción"
          }
        ],
        "nutrients": {
          "calories": 250,
          "protein": 10,
          "carbs": 35,
          "fat": 6
        },
        "nutrientMode": "manual",
        "manualNutrients": {
          "calories": 250,
          "protein": 10,
          "carbs": 35,
          "fat": 6
        },
        "nutrientComplete": false,
        "nutrientCoverage": 0.5,
        "id": "v3-meal",
        "date": "2026-12-03",
        "time": "13:15",
        "consumed": true
      }
    ],
    "mealTemplates": [
      {
        "title": "Tazón de prueba",
        "foods": [
          {
            "name": "Arroz cocido",
            "portion": "100 g",
            "foodId": "rice-cooked",
            "grams": 100,
            "estimatedNutrients": {
              "calories": 130,
              "protein": 2.7,
              "carbs": 28,
              "fat": 0.3
            }
          },
          {
            "name": "Ingrediente manual",
            "portion": "1 porción"
          }
        ],
        "nutrients": {
          "calories": 250,
          "protein": 10,
          "carbs": 35,
          "fat": 6
        },
        "nutrientMode": "manual",
        "manualNutrients": {
          "calories": 250,
          "protein": 10,
          "carbs": 35,
          "fat": 6
        },
        "nutrientComplete": false,
        "nutrientCoverage": 0.5,
        "id": "v3-recipe"
      }
    ],
    "reminders": [
      {
        "id": "v3-reminder-done",
        "title": "Pendiente de prueba completado",
        "date": "2026-12-01",
        "time": "16:00",
        "completed": true
      },
      {
        "id": "v3-reminder-next",
        "title": "Pendiente futuro de prueba",
        "date": "2026-12-06",
        "time": "09:30",
        "completed": false
      }
    ],
    "habits": [
      {
        "id": "v3-water",
        "title": "Agua de prueba",
        "target": 2,
        "unit": "L",
        "step": 0.25,
        "history": [
          "2026-12-01"
        ],
        "logs": {
          "2026-12-01": {
            "value": 2,
            "target": 2,
            "unit": "L"
          },
          "2026-12-02": {
            "value": 1,
            "target": 2,
            "unit": "L"
          }
        }
      },
      {
        "id": "v3-legacy-habit",
        "title": "Leer de prueba",
        "history": [
          "2026-11-30"
        ]
      }
    ],
    "medication": [
      {
        "id": "v3-med",
        "schedules": [
          {
            "start": "2026-11-01",
            "name": "Crema de prueba",
            "dose": "Según instrucciones registradas",
            "medicationType": "cream",
            "times": [
              "08:00"
            ]
          },
          {
            "start": "2026-12-01",
            "name": "Pastilla de prueba",
            "dose": "Según instrucciones registradas",
            "medicationType": "pill",
            "times": [
              "09:00",
              "21:00"
            ]
          }
        ]
      }
    ],
    "medicationLog": {
      "v3-med|2026-11-30|08:00": "taken",
      "v3-med|2026-12-01|09:00": "taken",
      "v3-med|2026-12-01|21:00": "omitted",
      "v3-med|2026-12-02|09:00": "pending"
    },
    "calendarEvents": [
      {
        "id": "v3-event",
        "title": "Cumpleaños ficticio",
        "notes": "Evento de prueba, sin datos personales.",
        "date": "2026-12-10",
        "time": "",
        "important": true
      }
    ],
    "settings": {
      "theme": "dark",
      "language": "en",
      "currency": "USD",
      "weekStartsOn": 0,
      "monthStartsOn": 15,
      "calendarView": "agenda",
      "calendarSort": "type",
      "homeOrder": [
        "money",
        "attention",
        "progress",
        "agenda",
        "gym",
        "nutrition",
        "fit",
        "completed"
      ],
      "hiddenHomeSections": [
        "fit"
      ],
      "notifications": {
        "enabled": true,
        "reminders": true,
        "medication": true,
        "capture": true,
        "captureTime": "20:30"
      },
      "widget": {
        "showBalance": true,
        "showHabits": true,
        "showReminder": true,
        "showMedication": true,
        "showActivity": false
      }
    },
    "accounts": [
      {
        "id": "v3-bank",
        "name": "Banco de prueba",
        "currency": "USD",
        "type": "bank",
        "openingBalanceCents": 100000,
        "archived": false
      },
      {
        "id": "v3-card",
        "name": "Tarjeta de prueba",
        "currency": "USD",
        "type": "credit",
        "openingBalanceCents": -30000,
        "archived": false
      },
      {
        "id": "v3-cash",
        "name": "Efectivo de prueba",
        "currency": "USD",
        "type": "cash",
        "openingBalanceCents": 5000,
        "archived": false
      },
      {
        "id": "v3-euro",
        "name": "Cuenta euros de prueba",
        "currency": "EUR",
        "type": "bank",
        "openingBalanceCents": 2000,
        "archived": false
      }
    ],
    "moneyCategories": [
      {
        "id": "v3-income-category",
        "name": "Trabajo",
        "type": "income",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "v3-expense-category",
        "name": "Compras",
        "type": "expense",
        "subcategories": [
          {
            "id": "v3-grocery",
            "name": "Supermercado",
            "archived": false
          },
          {
            "id": "v3-archived-sub",
            "name": "Anterior",
            "archived": true
          }
        ],
        "archived": false
      }
    ],
    "balanceAdjustments": [
      {
        "id": "v3-bank-adjustment",
        "accountId": "v3-bank",
        "deltaCents": -25,
        "date": "2026-12-02",
        "memo": "Conciliación ficticia"
      },
      {
        "id": "v3-card-adjustment",
        "accountId": "v3-card",
        "deltaCents": 100,
        "date": "2026-12-02",
        "memo": "Ajuste ficticio"
      }
    ],
    "moneyTransfers": [
      {
        "id": "v3-card-payment",
        "fromAccountId": "v3-bank",
        "toAccountId": "v3-card",
        "fromCents": 5000,
        "toCents": 5000,
        "date": "2026-12-03",
        "memo": "Pago ficticio"
      },
      {
        "id": "v3-cash-transfer",
        "fromAccountId": "v3-bank",
        "toAccountId": "v3-cash",
        "fromCents": 1000,
        "toCents": 1000,
        "date": "2026-12-03",
        "memo": ""
      }
    ],
    "customExercises": [
      {
        "id": "v3-custom-row",
        "name": "Mi remo",
        "muscle": "Espalda",
        "pattern": "row"
      }
    ],
    "nutritionProfile": {
      "mode": "manual",
      "manualCalories": 2000,
      "age": 25,
      "weightKg": 70,
      "heightCm": 170,
      "sex": "male",
      "activity": 1.6,
      "deficitPercent": 10,
      "pregnant": false,
      "breastfeeding": false
    }
  }
}
````
