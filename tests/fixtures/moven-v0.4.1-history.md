<!-- Frozen original v0.4.1 exporter. Fictional test data only. -->
# MOVEN · Respaldo completo

Exportado: 2026-12-07T12:00:00.000Z

Este documento incluye todos los registros, identificadores, historiales y ajustes. Conserva el bloque JSON completo para importarlo en MOVEN.

## Movimientos
[]

## Presupuestos
[]

## Notas
[]

## Rutinas
[]

## Entrenamientos
[]

## Comidas
[]

## Recetas
[]

## Recordatorios
[]

## Hábitos
[]

## Medicación

- **1:** 
  - **id:** v4-care
  - **schedules:** 
    - **1:** 
      - **start:** 2026-12-01
      - **name:** Cuidado ficticio
      - **dose:** Registro de prueba
      - **medicationType:** cream
      - **times:** 
        - **1:** 09:00
        - **2:** 23:00
      - **frequency:** wake-sleep
      - **timing:** 
        - **wakeTime:** 09:00
        - **sleepTime:** 23:00
  - **doseSnapshots:** 
    - **2026-12-06\|23:00:** 
      - **name:** Cuidado ficticio
      - **dose:** Registro de prueba
      - **medicationType:** cream

## Historial de tomas

- **v4-care\|2026-12-06\|23:00:** taken

## Eventos

- **1:** 
  - **id:** v4-event
  - **title:** Cumpleaños ficticio
  - **date:** 2026-12-08
  - **time:** 
  - **notes:** Datos de prueba
  - **important:** true

## Ajustes

- **theme:** dark
- **palette:** violet
- **tourCompleted:** false
- **language:** es
- **currency:** USD
- **weekStartsOn:** 1
- **monthStartsOn:** 1
- **calendarView:** month
- **calendarSort:** time
- **homeOrder:** 
  - **1:** attention
  - **2:** money
  - **3:** progress
  - **4:** gym
  - **5:** nutrition
  - **6:** agenda
  - **7:** fit
  - **8:** completed
- **hiddenHomeSections:** []
- **notifications:** 
  - **enabled:** false
  - **reminders:** true
  - **medication:** true
  - **capture:** false
  - **captureTime:** 20:00
  - **captureMode:** daily
  - **captureEveryHours:** 2
  - **captureStart:** 08:00
  - **captureEnd:** 22:00
  - **exactEnabled:** false
- **widget:** 
  - **showBalance:** true
  - **showHabits:** true
  - **showReminder:** true
  - **showMedication:** true
  - **showActivity:** true

## Cuentas

- **1:** 
  - **id:** legacy-USD
  - **name:** USD
  - **currency:** USD
  - **openingBalanceCents:** 0
  - **type:** cash
  - **archived:** false

## Categorías de dinero

- **1:** 
  - **id:** category-expense-alimentaci%C3%B3n
  - **name:** Alimentación
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **2:** 
  - **id:** category-expense-transporte
  - **name:** Transporte
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **3:** 
  - **id:** category-expense-salud
  - **name:** Salud
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **4:** 
  - **id:** category-expense-casa
  - **name:** Casa
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **5:** 
  - **id:** category-expense-compras
  - **name:** Compras
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **6:** 
  - **id:** category-expense-ocio
  - **name:** Ocio
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **7:** 
  - **id:** category-expense-otros%20gastos
  - **name:** Otros gastos
  - **type:** expense
  - **subcategories:** []
  - **archived:** false
- **8:** 
  - **id:** category-income-sueldo
  - **name:** Sueldo
  - **type:** income
  - **subcategories:** []
  - **archived:** false
- **9:** 
  - **id:** category-income-trabajo%20independiente
  - **name:** Trabajo independiente
  - **type:** income
  - **subcategories:** []
  - **archived:** false
- **10:** 
  - **id:** category-income-reembolso
  - **name:** Reembolso
  - **type:** income
  - **subcategories:** []
  - **archived:** false
- **11:** 
  - **id:** category-income-otros%20ingresos
  - **name:** Otros ingresos
  - **type:** income
  - **subcategories:** []
  - **archived:** false

## Ajustes de saldo
[]

## Transferencias
[]

## Ejercicios personales
[]

## Perfil de nutrición
{}

## Datos para restaurar en MOVEN

<!-- moven-backup:2 -->
```moven-backup-json
{
  "format": "moven-backup",
  "schemaVersion": 2,
  "exportedAt": "2026-12-07T12:00:00.000Z",
  "state": {
    "movements": [],
    "budgets": [],
    "notes": [],
    "routines": [],
    "sessions": [],
    "meals": [],
    "mealTemplates": [],
    "reminders": [],
    "habits": [],
    "medication": [
      {
        "id": "v4-care",
        "schedules": [
          {
            "start": "2026-12-01",
            "name": "Cuidado ficticio",
            "dose": "Registro de prueba",
            "medicationType": "cream",
            "times": [
              "09:00",
              "23:00"
            ],
            "frequency": "wake-sleep",
            "timing": {
              "wakeTime": "09:00",
              "sleepTime": "23:00"
            }
          }
        ],
        "doseSnapshots": {
          "2026-12-06|23:00": {
            "name": "Cuidado ficticio",
            "dose": "Registro de prueba",
            "medicationType": "cream"
          }
        }
      }
    ],
    "medicationLog": {
      "v4-care|2026-12-06|23:00": "taken"
    },
    "calendarEvents": [
      {
        "id": "v4-event",
        "title": "Cumpleaños ficticio",
        "date": "2026-12-08",
        "time": "",
        "notes": "Datos de prueba",
        "important": true
      }
    ],
    "settings": {
      "theme": "dark",
      "palette": "violet",
      "tourCompleted": false,
      "language": "es",
      "currency": "USD",
      "weekStartsOn": 1,
      "monthStartsOn": 1,
      "calendarView": "month",
      "calendarSort": "time",
      "homeOrder": [
        "attention",
        "money",
        "progress",
        "gym",
        "nutrition",
        "agenda",
        "fit",
        "completed"
      ],
      "hiddenHomeSections": [],
      "notifications": {
        "enabled": false,
        "reminders": true,
        "medication": true,
        "capture": false,
        "captureTime": "20:00",
        "captureMode": "daily",
        "captureEveryHours": 2,
        "captureStart": "08:00",
        "captureEnd": "22:00",
        "exactEnabled": false
      },
      "widget": {
        "showBalance": true,
        "showHabits": true,
        "showReminder": true,
        "showMedication": true,
        "showActivity": true
      }
    },
    "accounts": [
      {
        "id": "legacy-USD",
        "name": "USD",
        "currency": "USD",
        "openingBalanceCents": 0,
        "type": "cash",
        "archived": false
      }
    ],
    "moneyCategories": [
      {
        "id": "category-expense-alimentaci%C3%B3n",
        "name": "Alimentación",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-expense-transporte",
        "name": "Transporte",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-expense-salud",
        "name": "Salud",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-expense-casa",
        "name": "Casa",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-expense-compras",
        "name": "Compras",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-expense-ocio",
        "name": "Ocio",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-expense-otros%20gastos",
        "name": "Otros gastos",
        "type": "expense",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-income-sueldo",
        "name": "Sueldo",
        "type": "income",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-income-trabajo%20independiente",
        "name": "Trabajo independiente",
        "type": "income",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-income-reembolso",
        "name": "Reembolso",
        "type": "income",
        "subcategories": [],
        "archived": false
      },
      {
        "id": "category-income-otros%20ingresos",
        "name": "Otros ingresos",
        "type": "income",
        "subcategories": [],
        "archived": false
      }
    ],
    "balanceAdjustments": [],
    "moneyTransfers": [],
    "customExercises": [],
    "nutritionProfile": {}
  }
}
```
