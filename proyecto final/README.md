# Monitor y Control Real del Sistema Operativo

Aplicación de escritorio en **Python 3** (`tkinter` + `psutil`) compatible con **Windows** y **Linux** para monitorear hardware en tiempo real y controlar procesos y políticas del sistema operativo.

## Características

1. **Monitor de Hardware Real (cada 1 s):**
   - Porcentaje de uso individual de cada núcleo lógico de CPU.
   - Memoria RAM (`Total`, `Usada`, `Libre` en GB).
   - Memoria Swap / Paginación real.
2. **Control Real de Procesos Activos (Top 35):**
   - Ordenamiento por `CPU %` o `RAM`.
   - Cambio en vivo de afinidad de CPU (`cpu_affinity`), prioridad (`nice`) y política del programador del SO (`SCHED_OTHER`, `SCHED_BATCH`, `SCHED_IDLE`, `SCHED_FIFO`, `SCHED_RR` en Linux; clases Win32 y `EcoQoS` en Windows).
   - Manejo seguro de `AccessDenied` y procesos finalizados.
3. **Generador de Carga y Políticas:**
   - **Programadores de tareas para carga CPU:** `SO Nativo (Paralelo)`, `FIFO / FCFS (1 a la vez)`, `Round Robin (Quantum 1s)` y `Por Prioridades (Escalonado)`.
   - **Tipos de almacenamiento de memoria (500 MB):** `RAM Física Contigua`, `Paginación Bajo Demanda (mmap Lazy)`, `Archivo Mapeado en Disco (Page Cache)`, `RAM Bloqueada sin Swap (mlock/VirtualLock)` y `Bloques Fragmentados (50 x 10 MB)`.
4. **Registro de Cambios:**
   - Bitácora en vivo con las llamadas aplicadas al sistema operativo.

## Requisitos e Instalación

### Linux (Ubuntu / Debian / Mint)
```bash
sudo apt update
sudo apt install python3-tk python3-psutil
python3 os_monitor.py
```

*(Para aplicar políticas `SCHED_FIFO` / `SCHED_RR` o prioridad `Alta` en Linux, ejecutar con `sudo python3 os_monitor.py`).*

### Windows
```powershell
pip install -r requirements.txt
python os_monitor.py
```
