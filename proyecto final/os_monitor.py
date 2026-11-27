import ctypes
import datetime
import math
import mmap
import os
import queue
import subprocess
import sys
import tempfile
import threading
import time
import tkinter as tk
from tkinter import ttk

IS_WINDOWS = os.name == "nt"
HAS_POSIX_SCHED = hasattr(os, "sched_setscheduler") and hasattr(os, "sched_getscheduler")


# ---------------------------------------------------------------------------
# Modo Worker (subprocesos reales de carga CPU / Almacenamiento de Memoria)
# ---------------------------------------------------------------------------
def _run_cpu_worker():
    x = 1.0001
    while True:
        for _ in range(500_000):
            x = math.sqrt(x * x + 1.234567) % 1000.0 + 1.0


def _touch_pages(buf, size: int):
    for i in range(0, size, 4096):
        buf[i] = 1


def _lock_memory(buf_addr: int, size: int) -> str:
    if IS_WINDOWS:
        try:
            k32 = ctypes.windll.kernel32
            k32.GetCurrentProcess.restype = ctypes.c_void_p
            k32.SetProcessWorkingSetSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
            k32.SetProcessWorkingSetSize.restype = ctypes.c_int
            k32.VirtualLock.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
            k32.VirtualLock.restype = ctypes.c_int
            hproc = k32.GetCurrentProcess()
            k32.SetProcessWorkingSetSize(hproc, size + 64 * 1024 * 1024, size + 128 * 1024 * 1024)
            ok = k32.VirtualLock(buf_addr, size)
            return "VirtualLock OK (fijado en RAM)" if ok else f"VirtualLock limitado por SO (err={k32.GetLastError()})"
        except Exception as exc:
            return f"VirtualLock error: {exc}"
    try:
        libc = ctypes.CDLL("libc.so.6", use_errno=True)
        res = libc.mlock(ctypes.c_void_p(buf_addr), ctypes.c_size_t(size))
        if res == 0:
            return "mlock OK (fijado en RAM sin Swap)"
        err = ctypes.get_errno()
        return f"mlock limitado por SO (errno={err}, requiere ulimit/root)"
    except Exception as exc:
        return f"mlock no disponible: {exc}"


def _run_ram_worker(mode: str = "ram_contigua", mb: int = 500):
    size = mb * 1024 * 1024
    hold = []
    tmp_file = None

    if mode == "mmap_lazy":
        # Reserva virtual bajo demanda sin escribir páginas (RSS mínimo hasta uso)
        mm = mmap.mmap(-1, size)
        hold.append(mm)
        print(f"STATUS:mmap bajo demanda reservado ({mb} MB virtuales)", flush=True)
        while True:
            time.sleep(0.5)

    elif mode == "mmap_file":
        # Memoria mapeada respaldada por archivo temporal en disco (Page Cache)
        tmp_file = tempfile.TemporaryFile()
        tmp_file.truncate(size)
        mm = mmap.mmap(tmp_file.fileno(), size)
        for i in range(0, size, 4096):
            mm[i] = 1
        hold.extend([mm, tmp_file])
        print(f"STATUS:mmap respaldado en disco activo ({mb} MB)", flush=True)
        idx = 0
        while True:
            mm[idx] = (mm[idx] + 1) & 0xFF
            idx = (idx + 4096) % size
            time.sleep(0.25)

    elif mode == "fragmented":
        # 50 bloques independientes de 10 MB (asignación fragmentada en heap)
        chunk = 10 * 1024 * 1024
        count = max(1, mb // 10)
        for _ in range(count):
            b = bytearray(chunk)
            _touch_pages(b, chunk)
            hold.append(b)
        print(f"STATUS:{count} bloques fragmentados de 10 MB asignados en RAM", flush=True)
        idx = 0
        while True:
            b = hold[idx % len(hold)]
            b[0] = (b[0] + 1) & 0xFF
            idx += 1
            time.sleep(0.25)

    elif mode == "mlock":
        # Bloque contiguo fijado en RAM física para evitar paginación a Swap
        buf = (ctypes.c_ubyte * size)()
        ctypes.memset(buf, 1, size)
        status = _lock_memory(ctypes.addressof(buf), size)
        hold.append(buf)
        print(f"STATUS:{status}", flush=True)
        idx = 0
        while True:
            buf[idx] = (buf[idx] + 1) & 0xFF
            idx = (idx + 4096) % size
            time.sleep(0.25)

    else:
        # ram_contigua: bytearray contiguo con escritura en cada página de 4 KB
        block = bytearray(size)
        _touch_pages(block, size)
        hold.append(block)
        print(f"STATUS:RAM física contigua asignada ({mb} MB RSS)", flush=True)
        idx = 0
        while True:
            block[idx] = (block[idx] + 1) & 0xFF
            idx = (idx + 4096) % size
            time.sleep(0.25)


if len(sys.argv) >= 2 and sys.argv[1] in ("--worker-cpu", "--worker-ram"):
    if sys.argv[1] == "--worker-cpu":
        _run_cpu_worker()
    else:
        ram_mode = sys.argv[2] if len(sys.argv) >= 3 else "ram_contigua"
        _run_ram_worker(ram_mode, 500)
    sys.exit(0)

# ---------------------------------------------------------------------------
# Importación de psutil (solo en el proceso principal de la GUI)
# ---------------------------------------------------------------------------
try:
    import psutil
except ImportError:
    print("Error: falta la librería 'psutil'. Instálala con: pip install psutil")
    sys.exit(1)

GB = 1024 ** 3
MB = 1024 ** 2

if IS_WINDOWS:
    PRIORITY_VALUES = {
        "Baja": psutil.IDLE_PRIORITY_CLASS,
        "Normal": psutil.NORMAL_PRIORITY_CLASS,
        "Alta": psutil.HIGH_PRIORITY_CLASS,
    }
    PRIORITY_LABELS = {
        psutil.IDLE_PRIORITY_CLASS: "Baja",
        psutil.BELOW_NORMAL_PRIORITY_CLASS: "Baja",
        psutil.NORMAL_PRIORITY_CLASS: "Normal",
        psutil.ABOVE_NORMAL_PRIORITY_CLASS: "Alta",
        psutil.HIGH_PRIORITY_CLASS: "Alta",
        psutil.REALTIME_PRIORITY_CLASS: "Tiempo Real",
    }
    PROC_SCHEDULERS = [
        "Estándar (Prioridad Win32)",
        "Batch (Segundo Plano)",
        "Idle (Solo CPU Ociosa)",
        "EcoQoS (Eficiencia / Throttling)",
        "Tiempo Real (Crítico)",
    ]
else:
    PRIORITY_VALUES = {"Baja": 15, "Normal": 0, "Alta": -10}
    PRIORITY_LABELS = {}
    PROC_SCHEDULERS = [
        "SCHED_OTHER (CFS Estándar)",
        "SCHED_BATCH (Lotes)",
        "SCHED_IDLE (Ocioso)",
        "SCHED_FIFO (Tiempo Real)",
        "SCHED_RR (Tiempo Real)",
    ]

CPU_LOAD_SCHEDULERS = [
    "SO Nativo (Paralelo)",
    "FIFO / FCFS (1 a la vez)",
    "Round Robin (Quantum 1s)",
    "Por Prioridades (Escalonado)",
]

MEMORY_STORAGE_MODES = {
    "RAM Física Contigua (500 MB RSS)": "ram_contigua",
    "Paginación Bajo Demanda (mmap Lazy)": "mmap_lazy",
    "Archivo Mapeado en Disco (Page Cache)": "mmap_file",
    "RAM Bloqueada sin Swap (mlock/VirtualLock)": "mlock",
    "Bloques Fragmentados (50 x 10 MB)": "fragmented",
}


def nice_to_label(val: int) -> str:
    if IS_WINDOWS:
        return PRIORITY_LABELS.get(val, f"Otro ({val})")
    if val > 0:
        return "Baja"
    if val < 0:
        return "Alta"
    return "Normal"


def set_windows_eco_qos(pid: int, enable: bool) -> bool:
    """Activa o desactiva EcoQoS (ProcessPowerThrottling) en Windows 10/11."""
    if not IS_WINDOWS:
        return False

    class _POWER_THROTTLING(ctypes.Structure):
        _fields_ = [
            ("Version", ctypes.c_uint32),
            ("ControlMask", ctypes.c_uint32),
            ("StateMask", ctypes.c_uint32),
        ]

    PROCESS_SET_INFORMATION = 0x0200
    PROCESS_POWER_THROTTLING = 4
    EXECUTION_SPEED = 0x1
    k32 = ctypes.windll.kernel32
    k32.OpenProcess.argtypes = [ctypes.c_uint32, ctypes.c_int, ctypes.c_uint32]
    k32.OpenProcess.restype = ctypes.c_void_p
    k32.SetProcessInformation.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_uint32]
    k32.SetProcessInformation.restype = ctypes.c_int
    k32.CloseHandle.argtypes = [ctypes.c_void_p]
    handle = k32.OpenProcess(PROCESS_SET_INFORMATION, False, pid)
    if not handle:
        return False
    try:
        state = _POWER_THROTTLING(
            Version=1,
            ControlMask=EXECUTION_SPEED,
            StateMask=EXECUTION_SPEED if enable else 0,
        )
        return bool(
            k32.SetProcessInformation(
                handle, PROCESS_POWER_THROTTLING, ctypes.byref(state), ctypes.sizeof(state)
            )
        )
    finally:
        k32.CloseHandle(handle)


def get_swap_stats() -> tuple[int, int, int, float]:
    """Devuelve (total, used, free, percent) de Swap/Paginación con respaldo Windows."""
    try:
        sm = psutil.swap_memory()
        return sm.total, sm.used, sm.free, sm.percent
    except (RuntimeError, OSError):
        if not IS_WINDOWS:
            return 0, 0, 0, 0.0

    class _MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [
            ("dwLength", ctypes.c_uint32),
            ("dwMemoryLoad", ctypes.c_uint32),
            ("ullTotalPhys", ctypes.c_uint64),
            ("ullAvailPhys", ctypes.c_uint64),
            ("ullTotalPageFile", ctypes.c_uint64),
            ("ullAvailPageFile", ctypes.c_uint64),
            ("ullTotalVirtual", ctypes.c_uint64),
            ("ullAvailVirtual", ctypes.c_uint64),
            ("ullAvailExtendedVirtual", ctypes.c_uint64),
        ]

    m = _MEMORYSTATUSEX(dwLength=ctypes.sizeof(_MEMORYSTATUSEX))
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):
        return 0, 0, 0, 0.0
    total = max(0, m.ullTotalPageFile - m.ullTotalPhys)
    commit_used = max(0, m.ullTotalPageFile - m.ullAvailPageFile)
    phys_used = max(0, m.ullTotalPhys - m.ullAvailPhys)
    used = min(total, max(0, commit_used - phys_used))
    free = max(0, total - used)
    pct = (used / total * 100.0) if total else 0.0
    return total, used, free, pct


class CoreBar(tk.Frame):
    """Barra técnica rectangular para mostrar el uso de un núcleo o memoria."""

    def __init__(self, parent, title: str, width: int = 120, height: int = 14):
        super().__init__(parent, bg="#F0F0F0")
        self.bar_w = width
        self.bar_h = height
        self.lbl_title = tk.Label(
            self, text=title, width=9, anchor="w", bg="#F0F0F0", font=("Consolas", 9)
        )
        self.lbl_title.pack(side="left")
        self.canvas = tk.Canvas(
            self,
            width=width,
            height=height,
            bg="#FFFFFF",
            highlightthickness=1,
            highlightbackground="#7A7A7A",
        )
        self.canvas.pack(side="left", padx=(2, 4))
        self.rect = self.canvas.create_rectangle(0, 0, 0, height, fill="#2E7D32", width=0)
        self.lbl_val = tk.Label(
            self, text="  0.0%", width=7, anchor="e", bg="#F0F0F0", font=("Consolas", 9)
        )
        self.lbl_val.pack(side="left")

    def set_percent(self, pct: float, text: str | None = None):
        pct_clamped = max(0.0, min(100.0, pct))
        fill_w = int((pct_clamped / 100.0) * self.bar_w)
        color = "#2E7D32" if pct_clamped < 60 else ("#D97706" if pct_clamped < 85 else "#C62828")
        self.canvas.coords(self.rect, 0, 0, fill_w, self.bar_h)
        self.canvas.itemconfig(self.rect, fill=color)
        self.lbl_val.config(text=text if text is not None else f"{pct_clamped:5.1f}%")


class OSMonitorApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("Monitor y Control Real del Sistema Operativo")
        self.root.geometry("1080x780")
        self.root.minsize(940, 680)
        self.root.configure(bg="#EAEAEA")

        self.cpu_count = psutil.cpu_count(logical=True) or 1
        self.proc_cache: dict[int, psutil.Process] = {}
        self.load_workers: list[tuple[subprocess.Popen, str]] = []
        self.status_queue: queue.SimpleQueue[str] = queue.SimpleQueue()
        self.rr_index = 0
        self.selected_pid: int | None = None
        self.selected_name: str = ""

        self.sort_by = tk.StringVar(value="cpu")
        self.priority_var = tk.StringVar(value="Normal")
        self.proc_sched_var = tk.StringVar(value=PROC_SCHEDULERS[0])
        self.cpu_sched_var = tk.StringVar(value=CPU_LOAD_SCHEDULERS[0])
        self.mem_mode_var = tk.StringVar(value=list(MEMORY_STORAGE_MODES.keys())[0])
        self.core_vars: list[tk.BooleanVar] = [
            tk.BooleanVar(value=True) for _ in range(self.cpu_count)
        ]

        self._setup_style()
        self._build_ui()

        psutil.cpu_percent(interval=None, percpu=True)
        self._prime_processes()

        self.log(
            f"Panel iniciado ({'Windows' if IS_WINDOWS else 'Linux'} | {self.cpu_count} núcleos lógicos)."
        )
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        self.root.after(1000, self._update_loop)

    def _setup_style(self):
        style = ttk.Style()
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass
        style.configure("Treeview", font=("Consolas", 9), rowheight=21, relief="flat")
        style.configure("Treeview.Heading", font=("Segoe UI", 9, "bold"), relief="raised")

    def _section_frame(self, parent, title: str) -> tk.LabelFrame:
        return tk.LabelFrame(
            parent,
            text=f" {title} ",
            bg="#F0F0F0",
            fg="#111111",
            font=("Segoe UI", 9, "bold"),
            bd=1,
            relief=tk.SOLID,
            padx=8,
            pady=5,
        )

    def _build_ui(self):
        main = tk.Frame(self.root, bg="#EAEAEA", padx=8, pady=8)
        main.pack(fill="both", expand=True)

        # 1. Monitor de Hardware Real en Tiempo Vivo
        hw_frame = self._section_frame(main, "1. Monitor de Hardware Real en Tiempo Vivo (1 s)")
        hw_frame.pack(fill="x", pady=(0, 6))

        cores_box = tk.Frame(hw_frame, bg="#F0F0F0")
        cores_box.pack(fill="x", pady=(0, 5))
        cols = 4 if self.cpu_count > 8 else 2
        self.core_bars: list[CoreBar] = []
        for idx in range(self.cpu_count):
            bar = CoreBar(cores_box, f"Núcleo {idx:02d}", width=105, height=13)
            bar.grid(row=idx // cols, column=idx % cols, sticky="w", padx=(0, 14), pady=1)
            self.core_bars.append(bar)

        mem_box = tk.Frame(hw_frame, bg="#F0F0F0", bd=1, relief=tk.GROOVE, padx=6, pady=4)
        mem_box.pack(fill="x")
        self.ram_bar = CoreBar(mem_box, "RAM", width=180, height=14)
        self.ram_bar.grid(row=0, column=0, sticky="w")
        self.lbl_ram_detail = tk.Label(
            mem_box, text="", bg="#F0F0F0", font=("Consolas", 9), anchor="w"
        )
        self.lbl_ram_detail.grid(row=0, column=1, sticky="w", padx=(10, 0))

        self.swap_bar = CoreBar(mem_box, "Swap/Pag.", width=180, height=14)
        self.swap_bar.grid(row=1, column=0, sticky="w", pady=(3, 0))
        self.lbl_swap_detail = tk.Label(
            mem_box, text="", bg="#F0F0F0", font=("Consolas", 9), anchor="w"
        )
        self.lbl_swap_detail.grid(row=1, column=1, sticky="w", padx=(10, 0), pady=(3, 0))

        # 2. Procesos Activos + Panel Derecho
        mid = tk.Frame(main, bg="#EAEAEA")
        mid.pack(fill="both", expand=True, pady=(0, 6))

        proc_frame = self._section_frame(mid, "2. Procesos Activos Reales (Top 35)")
        proc_frame.pack(side="left", fill="both", expand=True, padx=(0, 6))

        toolbar = tk.Frame(proc_frame, bg="#F0F0F0")
        toolbar.pack(fill="x", pady=(0, 4))
        tk.Label(toolbar, text="Ordenar por:", bg="#F0F0F0", font=("Segoe UI", 9)).pack(side="left")
        tk.Radiobutton(
            toolbar, text="CPU %", variable=self.sort_by, value="cpu",
            command=self._refresh_processes, bg="#F0F0F0", font=("Segoe UI", 9)
        ).pack(side="left", padx=(6, 4))
        tk.Radiobutton(
            toolbar, text="RAM", variable=self.sort_by, value="ram",
            command=self._refresh_processes, bg="#F0F0F0", font=("Segoe UI", 9)
        ).pack(side="left")

        tree_wrap = tk.Frame(proc_frame, bg="#F0F0F0", bd=1, relief=tk.SOLID)
        tree_wrap.pack(fill="both", expand=True)

        columns = ("pid", "name", "cpu", "ram_mb", "ram_pct", "prio")
        self.tree = ttk.Treeview(tree_wrap, columns=columns, show="headings", selectmode="browse")
        headers = [
            ("pid", "PID", 65, "e"),
            ("name", "Proceso", 190, "w"),
            ("cpu", "CPU %", 65, "e"),
            ("ram_mb", "RAM (MB)", 85, "e"),
            ("ram_pct", "RAM %", 65, "e"),
            ("prio", "Prioridad", 85, "center"),
        ]
        for col, text, w, anchor in headers:
            self.tree.heading(col, text=text)
            self.tree.column(col, width=w, anchor=anchor)

        yscroll = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=yscroll.set)
        self.tree.pack(side="left", fill="both", expand=True)
        yscroll.pack(side="right", fill="y")
        self.tree.bind("<<TreeviewSelect>>", self._on_select_process)

        # Panel derecho: Control del Proceso + Generador de Carga y Políticas
        right_col = tk.Frame(mid, bg="#EAEAEA", width=340)
        right_col.pack(side="right", fill="y")
        right_col.pack_propagate(False)

        ctrl_frame = self._section_frame(right_col, "Control del Proceso (SO Real)")
        ctrl_frame.pack(fill="x", pady=(0, 6))

        self.lbl_sel = tk.Label(
            ctrl_frame,
            text="Selecciona un proceso de la lista",
            bg="#FFFFFF",
            bd=1,
            relief=tk.SOLID,
            font=("Consolas", 9, "bold"),
            anchor="w",
            padx=6,
            pady=3,
        )
        self.lbl_sel.pack(fill="x", pady=(0, 5))

        tk.Label(
            ctrl_frame, text="Afinidad de CPU (cpu_affinity):", bg="#F0F0F0", font=("Segoe UI", 9, "bold")
        ).pack(anchor="w")
        aff_grid = tk.Frame(ctrl_frame, bg="#F0F0F0")
        aff_grid.pack(fill="x", pady=(1, 4))
        for idx, var in enumerate(self.core_vars):
            tk.Checkbutton(
                aff_grid, text=f"C{idx}", variable=var, bg="#F0F0F0", font=("Consolas", 8)
            ).grid(row=idx // 4, column=idx % 4, sticky="w", padx=(0, 4))

        tk.Label(
            ctrl_frame, text="Programador del SO (Política):", bg="#F0F0F0", font=("Segoe UI", 9, "bold")
        ).pack(anchor="w")
        ttk.Combobox(
            ctrl_frame,
            textvariable=self.proc_sched_var,
            values=PROC_SCHEDULERS,
            state="readonly",
            font=("Consolas", 8),
        ).pack(fill="x", pady=(2, 4))

        tk.Label(
            ctrl_frame, text="Prioridad (nice / nivel):", bg="#F0F0F0", font=("Segoe UI", 9, "bold")
        ).pack(anchor="w")
        prio_row = tk.Frame(ctrl_frame, bg="#F0F0F0")
        prio_row.pack(fill="x", pady=(1, 6))
        for level in ("Baja", "Normal", "Alta"):
            tk.Radiobutton(
                prio_row, text=level, variable=self.priority_var, value=level,
                bg="#F0F0F0", font=("Segoe UI", 9)
            ).pack(side="left", padx=(0, 10))

        tk.Button(
            ctrl_frame,
            text="Aplicar Planificador y Afinidad",
            command=self._apply_process_controls,
            bg="#D9E2EC",
            activebackground="#BCCCDC",
            relief=tk.RAISED,
            bd=1,
            font=("Segoe UI", 9, "bold"),
            pady=3,
        ).pack(fill="x")

        # 3. Generador de Carga Real y Selección de Políticas
        load_frame = self._section_frame(right_col, "3. Generador de Carga y Políticas")
        load_frame.pack(fill="x")

        tk.Label(
            load_frame, text="Programador de Tareas (Carga CPU):", bg="#F0F0F0", font=("Segoe UI", 8, "bold")
        ).pack(anchor="w")
        cb_cpu_sched = ttk.Combobox(
            load_frame,
            textvariable=self.cpu_sched_var,
            values=CPU_LOAD_SCHEDULERS,
            state="readonly",
            font=("Consolas", 8),
        )
        cb_cpu_sched.pack(fill="x", pady=(1, 4))
        cb_cpu_sched.bind("<<ComboboxSelected>>", lambda _e: self._on_cpu_sched_changed())

        tk.Button(
            load_frame,
            text="Lanzar Carga Pesada de CPU",
            command=self._launch_cpu_load,
            bg="#E2E2E2",
            relief=tk.RAISED,
            bd=1,
            font=("Segoe UI", 9),
            pady=3,
        ).pack(fill="x", pady=(0, 6))

        tk.Label(
            load_frame, text="Tipo de Almacenamiento de Memoria:", bg="#F0F0F0", font=("Segoe UI", 8, "bold")
        ).pack(anchor="w")
        ttk.Combobox(
            load_frame,
            textvariable=self.mem_mode_var,
            values=list(MEMORY_STORAGE_MODES.keys()),
            state="readonly",
            font=("Consolas", 8),
        ).pack(fill="x", pady=(1, 4))

        tk.Button(
            load_frame,
            text="Lanzar Carga Real de RAM (500 MB)",
            command=self._launch_ram_load,
            bg="#E2E2E2",
            relief=tk.RAISED,
            bd=1,
            font=("Segoe UI", 9),
            pady=3,
        ).pack(fill="x", pady=(0, 5))

        tk.Button(
            load_frame,
            text="Detener Cargas de Prueba",
            command=self._stop_all_loads,
            bg="#F2DCDC",
            relief=tk.RAISED,
            bd=1,
            font=("Segoe UI", 9),
            pady=3,
        ).pack(fill="x")

        self.lbl_workers = tk.Label(
            load_frame, text="Cargas activas: 0", bg="#F0F0F0", font=("Consolas", 8), anchor="w"
        )
        self.lbl_workers.pack(fill="x", pady=(4, 0))

        # 4. Registro de Cambios
        log_frame = self._section_frame(main, "4. Registro de Cambios (Llamadas Reales al SO)")
        log_frame.pack(fill="x")

        log_wrap = tk.Frame(log_frame, bd=1, relief=tk.SOLID)
        log_wrap.pack(fill="both", expand=True)
        self.log_text = tk.Text(
            log_wrap,
            height=5,
            state=tk.DISABLED,
            bg="#FFFFFF",
            fg="#111111",
            font=("Consolas", 9),
            bd=0,
            wrap="word",
        )
        log_scroll = ttk.Scrollbar(log_wrap, orient="vertical", command=self.log_text.yview)
        self.log_text.configure(yscrollcommand=log_scroll.set)
        self.log_text.pack(side="left", fill="both", expand=True)
        log_scroll.pack(side="right", fill="y")

    def log(self, message: str):
        ts = datetime.datetime.now().strftime("%H:%M:%S")
        self.log_text.configure(state=tk.NORMAL)
        self.log_text.insert(tk.END, f"[{ts}] {message}\n")
        self.log_text.see(tk.END)
        self.log_text.configure(state=tk.DISABLED)

    def _prime_processes(self):
        for pid in psutil.pids():
            if pid == 0:
                continue
            try:
                p = psutil.Process(pid)
                p.cpu_percent(None)
                self.proc_cache[pid] = p
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                pass

    def _drain_status_queue(self):
        while not self.status_queue.empty():
            try:
                self.log(self.status_queue.get_nowait())
            except queue.Empty:
                break

    def _update_loop(self):
        self._drain_status_queue()
        self._refresh_hardware()
        self._tick_cpu_scheduler()
        self._refresh_processes()
        self._prune_workers()
        self.root.after(1000, self._update_loop)

    def _refresh_hardware(self):
        per_cpu = psutil.cpu_percent(interval=None, percpu=True)
        for bar, pct in zip(self.core_bars, per_cpu):
            bar.set_percent(pct)

        vm = psutil.virtual_memory()
        self.ram_bar.set_percent(vm.percent)
        self.lbl_ram_detail.config(
            text=f"Total: {vm.total / GB:5.2f} GB | Usada: {vm.used / GB:5.2f} GB | Libre: {vm.free / GB:5.2f} GB"
        )

        sw_total, sw_used, sw_free, sw_pct = get_swap_stats()
        self.swap_bar.set_percent(sw_pct)
        self.lbl_swap_detail.config(
            text=f"Total: {sw_total / GB:5.2f} GB | Usada: {sw_used / GB:5.2f} GB | Libre: {sw_free / GB:5.2f} GB"
        )

    def _refresh_processes(self):
        current_pids = set(psutil.pids())
        for dead in list(self.proc_cache.keys()):
            if dead not in current_pids:
                del self.proc_cache[dead]

        rows = []
        for pid in current_pids:
            if pid == 0:
                continue
            proc = self.proc_cache.get(pid)
            try:
                if proc is None:
                    proc = psutil.Process(pid)
                    proc.cpu_percent(None)
                    self.proc_cache[pid] = proc
                with proc.oneshot():
                    name = proc.name()
                    if IS_WINDOWS and name.lower() == "system idle process":
                        continue
                    cpu_raw = proc.cpu_percent(None)
                    cpu_pct = min(100.0, cpu_raw / self.cpu_count)
                    try:
                        rss = proc.memory_info().rss
                        mem_pct = proc.memory_percent()
                    except psutil.AccessDenied:
                        rss, mem_pct = 0, 0.0
                    try:
                        prio = nice_to_label(proc.nice())
                        if proc.status() == psutil.STATUS_STOPPED:
                            prio = f"{prio} (Cola)"
                    except psutil.AccessDenied:
                        prio = "Protegido"
                rows.append((pid, name, cpu_pct, rss / MB, mem_pct, prio))
            except (psutil.NoSuchProcess, psutil.ZombieProcess):
                self.proc_cache.pop(pid, None)
            except psutil.AccessDenied:
                pass

        if self.sort_by.get() == "ram":
            rows.sort(key=lambda r: (r[3], r[2]), reverse=True)
        else:
            rows.sort(key=lambda r: (r[2], r[3]), reverse=True)

        top_rows = rows[:35]
        yview = self.tree.yview()
        self.tree.delete(*self.tree.get_children())
        reselect_iid = None
        for pid, name, cpu_pct, ram_mb, mem_pct, prio in top_rows:
            iid = str(pid)
            self.tree.insert(
                "", "end", iid=iid,
                values=(pid, name, f"{cpu_pct:5.1f}", f"{ram_mb:7.1f}", f"{mem_pct:5.1f}", prio),
            )
            if pid == self.selected_pid:
                reselect_iid = iid

        if reselect_iid is not None:
            self.tree.selection_set(reselect_iid)
        if yview:
            self.tree.yview_moveto(yview[0])

    def _on_select_process(self, _event=None):
        sel = self.tree.selection()
        if not sel:
            return
        pid = int(sel[0])
        try:
            proc = self.proc_cache.get(pid) or psutil.Process(pid)
            name = proc.name()
            self.selected_pid = pid
            self.selected_name = name
            self.lbl_sel.config(text=f"PID {pid} ({name})")
        except (psutil.NoSuchProcess, psutil.ZombieProcess):
            self.log(f"PID {pid} ya terminó.")
            return
        except psutil.AccessDenied:
            self.selected_pid = pid
            self.selected_name = "?"
            self.lbl_sel.config(text=f"PID {pid} (Acceso denegado)")
            return

        try:
            aff = set(proc.cpu_affinity())
            for idx, var in enumerate(self.core_vars):
                var.set(idx in aff)
        except (psutil.AccessDenied, AttributeError, NotImplementedError):
            self.log(f"Aviso: sin permiso para leer afinidad de PID {pid} ({name}).")
        except (psutil.NoSuchProcess, psutil.ZombieProcess):
            return

        try:
            nice_val = proc.nice()
            label = nice_to_label(nice_val)
            if label in PRIORITY_VALUES:
                self.priority_var.set(label)
            if IS_WINDOWS:
                win_map = {
                    psutil.BELOW_NORMAL_PRIORITY_CLASS: PROC_SCHEDULERS[1],
                    psutil.IDLE_PRIORITY_CLASS: PROC_SCHEDULERS[2],
                    psutil.REALTIME_PRIORITY_CLASS: PROC_SCHEDULERS[4],
                }
                self.proc_sched_var.set(win_map.get(nice_val, PROC_SCHEDULERS[0]))
        except psutil.AccessDenied:
            self.log(f"Aviso: sin permiso para leer prioridad de PID {pid} ({name}).")
        except (psutil.NoSuchProcess, psutil.ZombieProcess):
            pass

        if HAS_POSIX_SCHED:
            try:
                pol = os.sched_getscheduler(pid)
                linux_map = {
                    os.SCHED_OTHER: PROC_SCHEDULERS[0],
                    getattr(os, "SCHED_BATCH", -1): PROC_SCHEDULERS[1],
                    getattr(os, "SCHED_IDLE", -1): PROC_SCHEDULERS[2],
                    os.SCHED_FIFO: PROC_SCHEDULERS[3],
                    os.SCHED_RR: PROC_SCHEDULERS[4],
                }
                if pol in linux_map:
                    self.proc_sched_var.set(linux_map[pol])
            except (PermissionError, ProcessLookupError, OSError):
                pass

    def _apply_process_controls(self):
        if self.selected_pid is None:
            self.log("Error: selecciona primero un proceso de la lista.")
            return

        pid = self.selected_pid
        selected_cores = [i for i, v in enumerate(self.core_vars) if v.get()]
        if not selected_cores:
            self.log("Error: debes dejar al menos 1 núcleo activo en cpu_affinity.")
            return

        prio_label = self.priority_var.get()
        sched_label = self.proc_sched_var.get()

        try:
            proc = psutil.Process(pid)
            name = proc.name()
        except (psutil.NoSuchProcess, psutil.ZombieProcess):
            self.log(f"Error: el proceso PID {pid} ya no existe.")
            self.selected_pid = None
            self.lbl_sel.config(text="Selecciona un proceso de la lista")
            return
        except psutil.AccessDenied:
            name = self.selected_name or str(pid)

        aff_ok = False
        sched_ok = False

        try:
            proc.cpu_affinity(selected_cores)
            aff_ok = True
        except psutil.AccessDenied:
            self.log(f"AccessDenied: sin permisos para cambiar cpu_affinity en PID {pid} ({name}).")
        except (psutil.NoSuchProcess, psutil.ZombieProcess):
            self.log(f"Error: PID {pid} finalizó antes de aplicar afinidad.")
            return
        except (ValueError, AttributeError, NotImplementedError) as exc:
            self.log(f"Error en cpu_affinity para PID {pid}: {exc}")

        if IS_WINDOWS:
            sched_ok = self._apply_windows_scheduler(proc, pid, name, sched_label, prio_label)
        else:
            sched_ok = self._apply_linux_scheduler(proc, pid, name, sched_label, prio_label)

        if aff_ok or sched_ok:
            try:
                real_cores = proc.cpu_affinity()
            except Exception:
                real_cores = selected_cores
            self.log(
                f"PID {pid} ({name}) -> Núcleos {real_cores} | Programador: {sched_label} | Prioridad: {prio_label.upper()}"
            )
            self._refresh_processes()

    def _apply_windows_scheduler(self, proc, pid: int, name: str, sched_label: str, prio_label: str) -> bool:
        try:
            if sched_label == PROC_SCHEDULERS[1]:  # Batch
                set_windows_eco_qos(pid, False)
                proc.nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
            elif sched_label == PROC_SCHEDULERS[2]:  # Idle
                set_windows_eco_qos(pid, False)
                proc.nice(psutil.IDLE_PRIORITY_CLASS)
            elif sched_label == PROC_SCHEDULERS[3]:  # EcoQoS
                proc.nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
                if not set_windows_eco_qos(pid, True):
                    self.log(f"Aviso: EcoQoS no soportado/permitido en PID {pid}; aplicado BelowNormal.")
            elif sched_label == PROC_SCHEDULERS[4]:  # Tiempo Real
                set_windows_eco_qos(pid, False)
                proc.nice(psutil.REALTIME_PRIORITY_CLASS)
            else:  # Estándar
                set_windows_eco_qos(pid, False)
                proc.nice(PRIORITY_VALUES[prio_label])
            return True
        except psutil.AccessDenied:
            self.log(f"AccessDenied: sin permisos para aplicar {sched_label} en PID {pid} ({name}).")
        except (psutil.NoSuchProcess, psutil.ZombieProcess):
            self.log(f"Error: PID {pid} finalizó antes de aplicar programador.")
        return False

    def _apply_linux_scheduler(self, proc, pid: int, name: str, sched_label: str, prio_label: str) -> bool:
        pol_map = {
            PROC_SCHEDULERS[0]: (os.SCHED_OTHER, 0),
            PROC_SCHEDULERS[1]: (getattr(os, "SCHED_BATCH", os.SCHED_OTHER), 0),
            PROC_SCHEDULERS[2]: (getattr(os, "SCHED_IDLE", os.SCHED_OTHER), 0),
            PROC_SCHEDULERS[3]: (os.SCHED_FIFO, {"Baja": 10, "Normal": 50, "Alta": 80}[prio_label]),
            PROC_SCHEDULERS[4]: (os.SCHED_RR, {"Baja": 10, "Normal": 50, "Alta": 80}[prio_label]),
        }
        applied = False
        if HAS_POSIX_SCHED and sched_label in pol_map:
            pol, rt_prio = pol_map[sched_label]
            try:
                os.sched_setscheduler(pid, pol, os.sched_param(rt_prio))
                applied = True
            except PermissionError:
                self.log(
                    f"AccessDenied: sin permisos (requiere sudo/CAP_SYS_NICE) para {sched_label} en PID {pid} ({name})."
                )
            except (ProcessLookupError, OSError) as exc:
                self.log(f"Error en sched_setscheduler para PID {pid}: {exc}")

        if sched_label in (PROC_SCHEDULERS[0], PROC_SCHEDULERS[1]):
            try:
                proc.nice(PRIORITY_VALUES[prio_label])
                applied = True
            except psutil.AccessDenied:
                self.log(
                    f"AccessDenied: sin permisos para asignar nice={PRIORITY_VALUES[prio_label]} a PID {pid} ({name})."
                )
            except (psutil.NoSuchProcess, psutil.ZombieProcess):
                pass
        return applied

    # -----------------------------------------------------------------------
    # Generador de Carga y Políticas de Planificación / Memoria
    # -----------------------------------------------------------------------
    def _get_cpu_worker_procs(self) -> list[psutil.Process]:
        procs = []
        for p, kind in self.load_workers:
            if kind == "CPU" and p.poll() is None:
                try:
                    procs.append(psutil.Process(p.pid))
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
        return procs

    def _on_cpu_sched_changed(self):
        sched = self.cpu_sched_var.get()
        self.rr_index = 0
        self.log(f"Programador de carga CPU cambiado a: {sched}.")
        self._apply_cpu_load_scheduler(log_action=True)

    def _tick_cpu_scheduler(self):
        if self.cpu_sched_var.get() == CPU_LOAD_SCHEDULERS[2]:  # Round Robin (Quantum 1s)
            self._apply_cpu_load_scheduler(log_action=False)
        elif self.cpu_sched_var.get() == CPU_LOAD_SCHEDULERS[1]:  # FIFO (asegurar siguiente si terminó)
            self._apply_cpu_load_scheduler(log_action=False)

    def _set_worker_paused(self, proc: psutil.Process, pause: bool):
        try:
            is_stopped = proc.status() == psutil.STATUS_STOPPED
            if pause and not is_stopped:
                proc.suspend()
            elif not pause and is_stopped:
                for _ in range(5):
                    proc.resume()
                    if proc.status() != psutil.STATUS_STOPPED:
                        break
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            pass

    def _apply_cpu_load_scheduler(self, log_action: bool = False):
        workers = self._get_cpu_worker_procs()
        if not workers:
            return
        sched = self.cpu_sched_var.get()
        all_cores = list(range(self.cpu_count))

        if sched == CPU_LOAD_SCHEDULERS[0]:  # SO Nativo (Paralelo)
            for w in workers:
                self._set_worker_paused(w, False)
                try:
                    w.nice(PRIORITY_VALUES["Normal"])
                    w.cpu_affinity(all_cores)
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
            if log_action:
                self.log("Planificador SO Nativo: todos los workers CPU activos en paralelo.")

        elif sched == CPU_LOAD_SCHEDULERS[1]:  # FIFO / FCFS (1 a la vez)
            for idx, w in enumerate(workers):
                self._set_worker_paused(w, idx != 0)
            if log_action:
                queued = [w.pid for w in workers[1:]]
                self.log(f"Planificador FIFO: PID {workers[0].pid} ejecutándose; en cola (suspendidos) {queued}.")

        elif sched == CPU_LOAD_SCHEDULERS[2]:  # Round Robin (Quantum 1s)
            self.rr_index = self.rr_index % len(workers)
            active_pid = workers[self.rr_index].pid
            for idx, w in enumerate(workers):
                self._set_worker_paused(w, idx != self.rr_index)
            self.rr_index = (self.rr_index + 1) % len(workers)
            if log_action:
                self.log(f"Planificador Round Robin (Q=1s): turno activo para PID {active_pid}.")

        elif sched == CPU_LOAD_SCHEDULERS[3]:  # Por Prioridades (Escalonado)
            levels = ["Alta", "Normal", "Baja"]
            assigned = []
            for idx, w in enumerate(workers):
                lvl = levels[min(idx, len(levels) - 1)]
                self._set_worker_paused(w, False)
                try:
                    w.nice(PRIORITY_VALUES[lvl])
                    assigned.append(f"{w.pid}:{lvl}")
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    assigned.append(f"{w.pid}:Denied")
            if log_action:
                self.log(f"Planificador por Prioridades: {', '.join(assigned)}.")

    def _spawn_worker(self, args: list[str], kind: str, read_status: bool = False) -> int | None:
        try:
            kwargs: dict = {}
            if IS_WINDOWS:
                kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
            if read_status:
                kwargs["stdout"] = subprocess.PIPE
                kwargs["text"] = True
            p = subprocess.Popen([sys.executable, os.path.abspath(__file__), *args], **kwargs)
            self.load_workers.append((p, kind))
            if read_status and p.stdout is not None:
                threading.Thread(
                    target=self._watch_worker_status, args=(p, kind), daemon=True
                ).start()
            return p.pid
        except Exception as exc:
            self.log(f"Error al lanzar carga {kind}: {exc}")
            return None

    def _watch_worker_status(self, proc: subprocess.Popen, kind: str):
        try:
            line = proc.stdout.readline().strip()
            if line.startswith("STATUS:"):
                msg = line.removeprefix("STATUS:")
                self.status_queue.put(f"PID {proc.pid} ({kind}): {msg}")
        except Exception:
            pass

    def _launch_cpu_load(self):
        count = min(4, max(2, self.cpu_count // 2))
        pids = []
        for _ in range(count):
            pid = self._spawn_worker(["--worker-cpu"], "CPU")
            if pid is not None:
                pids.append(pid)
        if pids:
            self.log(
                f"Carga pesada de CPU lanzada ({self.cpu_sched_var.get()}): PIDs {pids}."
            )
            self._apply_cpu_load_scheduler(log_action=True)
        self._prune_workers()

    def _launch_ram_load(self):
        mode_label = self.mem_mode_var.get()
        mode_key = MEMORY_STORAGE_MODES[mode_label]
        pid = self._spawn_worker(["--worker-ram", mode_key], mode_label, read_status=True)
        if pid is not None:
            self.log(f"Carga de memoria lanzada [{mode_label}] en PID {pid}.")
        self._prune_workers()

    def _prune_workers(self):
        self.load_workers = [(p, k) for p, k in self.load_workers if p.poll() is None]
        self.lbl_workers.config(text=f"Cargas activas: {len(self.load_workers)}")

    def _stop_all_loads(self):
        stopped = []
        for p, kind in self.load_workers:
            if p.poll() is None:
                try:
                    p.terminate()
                    stopped.append(f"{p.pid} ({kind})")
                except Exception:
                    pass
        self.load_workers.clear()
        self.lbl_workers.config(text="Cargas activas: 0")
        if stopped:
            self.log(f"Cargas de prueba detenidas: {', '.join(stopped)}.")
        else:
            self.log("No hay procesos de carga activos para detener.")

    def _on_close(self):
        for p, _ in self.load_workers:
            if p.poll() is None:
                try:
                    p.terminate()
                except Exception:
                    pass
        self.root.destroy()


if __name__ == "__main__":
    root = tk.Tk()
    app = OSMonitorApp(root)
    root.mainloop()
