import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Network, Layers, PlusCircle, Server, Cpu, Trash2, SlidersHorizontal } from "lucide-react";

import { Pencil } from "lucide-react";
import { apiEntidades } from "@/api/Sedes";
import { apiSensor } from "@/api/sensor";
import Swal from "sweetalert2";
import type { Sede, Area, Modulo, ActuatorConfig, ActuatorControlType } from "@/types/entidad";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/hooks/usePermissions";

export const AdminAreasHosts = () => {
  const { id_entidad, id_sede } = useParams<{ id_entidad: string; id_sede: string }>();
  const navigate = useNavigate();

  const [sede, setSede] = useState<Sede | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [entidadName, setEntidadName] = useState("");
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [editingAreaName, setEditingAreaName] = useState("");
  const { canEditSites, canAccessEntity, allowedSedeIds, isSuperAdmin, isEntidadAdmin } = usePermissions();

  const [selectedTipoSensor, setSelectedTipoSensor] = useState<"MT" | "MA" | "ME" | "ACT">("MT");

  const tipoSensorMap = { MT: "Temperatura", MA: "Ambiente", ME: "Energía", ACT: "Actuador - Interruptor" };
  const actuatorTypeLabels: Record<ActuatorControlType, string> = {
    pulsador: "Actuador - Pulsador",
    interruptor: "Actuador - Interruptor",
    slider: "Actuador - Slider",
  };
  const emptyActuator = (idModulo = ""): ActuatorConfig => ({
    control_type: "interruptor",
    mqtt_topic: idModulo ? `actuator/${idModulo}` : "",
    state_topic: idModulo ? `sensor/actuator/${idModulo}` : "",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    retain: true,
  });

  const generateUniqueIdModulo = async (tipo: string, entidad: string): Promise<string> => {
    const siglas = entidad.split(/\s+/).map(w => w[0]).join("").slice(0, 5).toUpperCase();
    let counter = 1;
    let id = `${tipo}_${siglas}_${String(counter).padStart(3, "0")}`;
    
    while (await apiSensor.checkModuloId(id)) {
      counter++;
      id = `${tipo}_${siglas}_${String(counter).padStart(3, "0")}`;
    }
    
    return id;
  };

  // Estados para modales
  const [isHostModalOpen, setIsHostModalOpen] = useState(false);
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [isModuloModalOpen, setIsModuloModalOpen] = useState(false);
  
  // Estado para saber a qué área le estamos agregando un módulo
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  // Estado para edición de módulo
  const [editingModulo, setEditingModulo] = useState<null | Modulo>(null);
  const [editingIsActuator, setEditingIsActuator] = useState(false);

  // Estados para formularios
  const [hostData, setHostData] = useState({ host: "" });
  const [areaData, setAreaData] = useState({ name: "" });
  const [moduloData, setModuloData] = useState({
    ubicacion: "",
    host: "",
    type_modulo: "",
    modulo: "",
    id_modulo: "",
  });
  const [actuatorData, setActuatorData] = useState<ActuatorConfig>(() => emptyActuator());

  // Cargar datos de la sede actual
  const fetchSedeData = async () => {
    if (!id_entidad || !id_sede) return;
    setLoading(true);
    try {
      if (!canEditSites || !canAccessEntity(id_entidad)) {
        setAccessDenied(true);
        setSede(null);
        return;
      }
      if (!isSuperAdmin && !isEntidadAdmin && !allowedSedeIds.includes(id_sede)) {
        setAccessDenied(true);
        setSede(null);
        return;
      }
      // Como el backend trae todas las sedes, filtramos la que necesitamos
      const [sedes, entidad] = await Promise.all([
        apiEntidades.getSedes(id_entidad),
        apiEntidades.getEntidad(id_entidad),
      ]);
      const sedeActual = sedes.find(s => s._id === id_sede);
      setSede(sedeActual || null);
      setEntidadName(entidad.name);
      setAccessDenied(false);
    } catch (error) {
      console.error("Error al obtener detalles de la sede:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSedeData();
  }, [id_entidad, id_sede]);

  // Manejadores de envío (Submits)
  const handleAddHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id_entidad || !id_sede) return;
    try {
      await apiEntidades.addHost(id_entidad, id_sede, hostData);
      setIsHostModalOpen(false);
      setHostData({ host: "" });
      fetchSedeData();
    } catch (error) {
      console.error("Error al registrar host:", error);
    }
  };

  const handleAddArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id_entidad || !id_sede) return;
    try {
      await apiEntidades.addArea(id_entidad, id_sede, areaData);
      setIsAreaModalOpen(false);
      setAreaData({ name: "" });
      fetchSedeData();
    } catch (error) {
      console.error("Error al registrar área:", error);
    }
  };

  const handleAddModulo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id_entidad || !id_sede || !selectedAreaId) return;
    try {
      const isActuator = selectedTipoSensor === "ACT";
      const payload = {
        ...moduloData,
        categoria: (isActuator ? "actuador" : "sensor") as "sensor" | "actuador",
        ...(isActuator
          ? {
              actuator: {
                ...actuatorData,
                mqtt_topic: actuatorData.mqtt_topic.trim() || `actuator/${moduloData.id_modulo}`,
                state_topic: actuatorData.state_topic?.trim() || `sensor/actuator/${moduloData.id_modulo}`,
                retain: actuatorData.control_type === "pulsador" ? false : Boolean(actuatorData.retain),
              },
            }
          : {}),
      };
      await apiEntidades.addModulo(id_entidad, id_sede, selectedAreaId, payload);
      setIsModuloModalOpen(false);
      setModuloData({ ubicacion: "", host: "", type_modulo: "", modulo: "", id_modulo: "" });
      setActuatorData(emptyActuator());
      fetchSedeData();
    } catch (error) {
      console.error("Error al registrar módulo:", error);
    }
  };

  const handleDeleteModulo = async (moduloId: string) => {
    const result = await Swal.fire({
      title: '<span class="text-red-600 text-xl font-semibold">Eliminar Sensor</span>',
      html: `<p class="text-sm text-muted-foreground">¿Estás seguro de eliminar el sensor <strong>${moduloId}</strong>? Esta acción no se puede deshacer.</p>`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Eliminar",
      cancelButtonText: "Cancelar",
      reverseButtons: true,
    });
    if (!result.isConfirmed) return;
    try {
      const response = await apiSensor.deleteSensorModule(moduloId);
      console.log("Respuesta al eliminar módulo:", response);
      fetchSedeData();
    } catch (error) {
      console.error("Error al eliminar módulo:", error);
    }
  };

  const handleOpenEditModulo = (areaId: string, mod: Modulo) => {
    const isActuator =
      mod.categoria === "actuador" ||
      Boolean(mod.actuator?.control_type) ||
      mod.id_modulo.toUpperCase().startsWith("ACT");
    setSelectedAreaId(areaId);
    setEditingModulo(mod);
    setEditingIsActuator(isActuator);
    setModuloData({
      ubicacion: mod.ubicacion,
      host: mod.host || "0.0.0.0",
      type_modulo: mod.type_modulo,
      modulo: mod.modulo,
      id_modulo: mod.id_modulo,
    });
    setActuatorData(
      isActuator
        ? {
            ...emptyActuator(mod.id_modulo),
            ...(mod.actuator ?? {}),
            mqtt_topic: mod.actuator?.mqtt_topic || `actuator/${mod.id_modulo}`,
            state_topic: mod.actuator?.state_topic || `sensor/actuator/${mod.id_modulo}`,
            retain: mod.actuator?.control_type === "pulsador" ? false : (mod.actuator?.retain ?? true),
          }
        : emptyActuator(mod.id_modulo)
    );
    setIsModuloModalOpen(true);
  };

  const handleEditModulo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModulo) return;
    try {
      const response = await apiSensor.updateSensorModule(editingModulo.id_modulo, {
        module: moduloData.modulo,
        ubicacion: moduloData.ubicacion,
        host: moduloData.host,
        tipo: moduloData.type_modulo,
        ...(editingIsActuator
          ? {
              categoria: "actuador",
              actuator: {
                ...actuatorData,
                mqtt_topic: actuatorData.mqtt_topic.trim() || `actuator/${editingModulo.id_modulo}`,
                state_topic: actuatorData.state_topic?.trim() || `sensor/actuator/${editingModulo.id_modulo}`,
                retain: actuatorData.control_type === "pulsador" ? false : Boolean(actuatorData.retain),
              },
            }
          : {}),
      });
      console.log("Respuesta al editar módulo:", response);
      setIsModuloModalOpen(false);
      setEditingModulo(null);
      setEditingIsActuator(false);
      setModuloData({ ubicacion: "", host: "", type_modulo: "", modulo: "", id_modulo: "" });
      setActuatorData(emptyActuator());
      fetchSedeData();
    } catch (error) {
      console.error("Error al editar módulo:", error);
    }
  };

  const handleRenameArea = async (areaId: string) => {
    if (!id_entidad || !id_sede || !editingAreaName.trim()) {
      setEditingAreaId(null);
      return;
    }
    try {
      await apiEntidades.renameArea(id_entidad, id_sede, areaId, editingAreaName.trim());
      setEditingAreaId(null);
      fetchSedeData();
    } catch (error) {
      console.error("Error al renombrar el área:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-40">
        <p className="text-[#64748b] animate-pulse">Cargando detalles de la sede...</p>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="p-6 text-center">
        <h2 className="text-xl font-bold text-[#1e293b]">No tienes permisos para esta sede</h2>
        <Button className="mt-4 bg-[#00554f] hover:bg-[#004a45] text-white" onClick={() => navigate(-1)}>Volver</Button>
      </div>
    );
  }

  if (!sede) {
    return (
      <div className="p-6 text-center">
        <h2 className="text-xl font-bold text-[#1e293b]">Sede no encontrada</h2>
        <Button className="mt-4 bg-[#00554f] hover:bg-[#004a45] text-white" onClick={() => navigate(-1)}>Volver</Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      {/* Encabezado */}
      <div className="flex items-center gap-4 border-b pb-4">
        <Button variant="outline" size="icon" onClick={() => navigate(-1)} className="text-[#00554f] hover:text-[#00554f]">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[#00554f] font-medium">Administración</p>
          <h1 className="text-3xl font-bold tracking-tight text-[#1e293b] mt-1">{sede.name}</h1>
          <p className="text-[#64748b] mt-1">
            {sede.address} | {sede.city}, {sede.department}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* COLUMNA IZQUIERDA: GESTIÓN DE HOSTS */}
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold flex items-center gap-2 text-[#1e293b]">
              <Network size={20} className="text-[#00554f]" /> Hosts Autorizados
            </h2>
            
            <Dialog open={isHostModalOpen} onOpenChange={setIsHostModalOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="flex gap-2 text-[#00554f] border-[#00554f] hover:bg-[#00554f] hover:text-white">
                  <PlusCircle size={16} /> Añadir
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle className="text-[#1e293b]">Registrar Host</DialogTitle></DialogHeader>
                <form onSubmit={handleAddHost} className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="host" className="text-[#64748b]">Dirección IP o Dominio</Label>
                    <Input id="host" placeholder="Ej. 192.168.1.100" value={hostData.host} onChange={(e) => setHostData({ host: e.target.value })} required />
                  </div>
                  <Button type="submit" className="w-full bg-[#00554f] hover:bg-[#004a45] text-white">Guardar Host</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          <Card className="border-[#00554f]/20">
            <CardContent className="p-4 space-y-2">
              {sede.host && sede.host.length > 0 ? (
                sede.host.map((h, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 bg-muted/50 rounded-md border text-sm">
                    <Server size={14} className="text-[#00554f]" /> <span className="text-[#1e293b]">{h}</span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-[#64748b] text-center py-4">No hay hosts registrados.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* COLUMNA DERECHA: GESTIÓN DE ÁREAS Y MÓDULOS */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold flex items-center gap-2 text-[#1e293b]">
              <Layers size={20} className="text-[#00554f]" /> Áreas y Módulos
            </h2>
            
            <Dialog open={isAreaModalOpen} onOpenChange={setIsAreaModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="flex gap-2 bg-[#00554f] hover:bg-[#004a45] text-white">
                  <PlusCircle size={16} /> Nueva Área
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle className="text-[#1e293b]">Crear Área</DialogTitle></DialogHeader>
                <form onSubmit={handleAddArea} className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="areaName" className="text-[#64748b]">Nombre del Área</Label>
                    <Input id="areaName" placeholder="Ej. Cuarto de Servidores" value={areaData.name} onChange={(e) => setAreaData({ name: e.target.value })} required />
                  </div>
                  <Button type="submit" className="w-full bg-[#00554f] hover:bg-[#004a45] text-white">Guardar Área</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          <div className="space-y-4">
            {sede.areas && sede.areas.length > 0 ? (
              sede.areas.map((area: Area) => (
                <Card key={area._id} className="border border-[#00554f]/20 shadow-sm">
                  <CardHeader className="bg-[#f8fafc] py-3 border-b flex flex-row justify-between items-center">
                    {editingAreaId === area._id ? (
                      <input
                        className="w-48 lg:w-64 rounded border border-[#00554f] px-2 py-0.5 text-sm outline-none font-semibold text-[#1e293b]"
                        value={editingAreaName}
                        onChange={(e) => setEditingAreaName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRenameArea(area._id!);
                          if (e.key === "Escape") setEditingAreaId(null);
                        }}
                        onBlur={() => handleRenameArea(area._id!)}
                        autoFocus
                      />
                    ) : (
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-lg text-[#1e293b]">{area.name}</CardTitle>
                        <button
                          onClick={() => {
                            setEditingAreaId(area._id!);
                            setEditingAreaName(area.name);
                          }}
                          className="p-1 rounded-md text-[#64748b] hover:text-[#00554f] hover:bg-[#f1f5f9] transition-colors"
                          title="Renombrar área"
                        >
                          <Pencil size={14} />
                        </button>
                      </div>
                    )}
                    {editingAreaId !== area._id && (
                    <Button variant="outline" size="sm" className="border-[#00554f] text-[#00554f] hover:bg-[#00554f] hover:text-white" onClick={async () => { 
                      setSelectedAreaId(area._id!);
                      setSelectedTipoSensor("MT");
                      const newId = await generateUniqueIdModulo("MT", entidadName);
                      setModuloData({
                        ubicacion: "",
                        host: "0.0.0.0",
                        type_modulo: tipoSensorMap.MT,
                        modulo: "",
                        id_modulo: newId,
                      });
                      setIsModuloModalOpen(true);
                    }}>
                      <PlusCircle size={14} className="mr-1" /> Añadir Sensor/Módulo
                    </Button>
                    )}
                  </CardHeader>
                  
                  <CardContent className="p-4">
                    {area.modulos && area.modulos.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {area.modulos.map((mod, idx) => {
                          const isActuator =
                            mod.categoria === "actuador" ||
                            Boolean(mod.actuator?.control_type) ||
                            mod.id_modulo?.toUpperCase().startsWith("ACT");
                          return (
                          <div key={idx} className="p-3 border rounded-md flex items-start gap-3 bg-card relative group">
                            {isActuator ? (
                              <SlidersHorizontal className="text-indigo-600 mt-1 shrink-0" size={18} />
                            ) : (
                              <Cpu className="text-[#00554f] mt-1 shrink-0" size={18} />
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm text-[#1e293b]">{mod.modulo} <span className="text-xs text-[#64748b]">({mod.id_modulo})</span></p>
                              <p className="text-xs text-[#64748b] mt-1">Tipo: {mod.type_modulo}</p>
                              <p className="text-xs text-[#64748b]">Ubicación: {mod.ubicacion}</p>
                              {isActuator && (
                                <p className="text-[11px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded mt-1 truncate" title={`Topic comando: ${mod.actuator?.mqtt_topic || `actuator/${mod.id_modulo}`}`}>
                                  MQTT: {mod.actuator?.mqtt_topic || `actuator/${mod.id_modulo}`}
                                </p>
                              )}
                              <p className="text-xs font-mono mt-1 px-1 bg-muted inline-block rounded">{mod.host}</p>
                            </div>
                            <button
                              onClick={() => {
                                setSelectedAreaId(area._id!);
                                handleDeleteModulo(mod.id_modulo);
                              }}
                              className="absolute top-2 right-2 p-1.5 rounded-md opacity-0 group-hover:opacity-100 hover:bg-red-100 text-red-600 transition-opacity"
                              title="Eliminar módulo"
                            >
                              <Trash2 size={14} />
                            </button>
                            <button
                              onClick={() => handleOpenEditModulo(area._id!, mod)}
                              className="absolute top-2 right-10 p-1.5 rounded-md opacity-0 group-hover:opacity-100 hover:bg-blue-100 text-blue-600 transition-opacity"
                              title="Editar módulo"
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-[#64748b] text-center py-2">No hay módulos registrados en esta área.</p>
                    )}
                  </CardContent>
                </Card>
              ))
            ) : (
              <div className="text-center p-8 border border-dashed rounded-lg bg-muted/20">
                <Layers className="mx-auto h-10 w-10 text-[#00554f] opacity-50 mb-3" />
                <p className="text-sm text-[#64748b]">No hay áreas registradas. Crea una para comenzar a añadir sensores.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL GLOBAL PARA AÑADIR/EDITAR MÓDULO (Sensor / Actuador) */}
      <Dialog open={isModuloModalOpen} onOpenChange={(open) => {
        setIsModuloModalOpen(open);
        if (!open) {
          setEditingModulo(null);
          setEditingIsActuator(false);
          setModuloData({ ubicacion: "", host: "", type_modulo: "", modulo: "", id_modulo: "" });
          setActuatorData(emptyActuator());
        }
      }}>
        <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-[#1e293b]">{editingModulo ? "Editar Módulo" : "Registrar Sensor / Actuador"}</DialogTitle></DialogHeader>
          <form onSubmit={editingModulo ? handleEditModulo : handleAddModulo} className="space-y-4 py-4">
            {!editingModulo && (
              <div className="space-y-2">
                <Label htmlFor="tipo_sensor" className="text-[#64748b]">Categoría / Tipo de Módulo</Label>
                <select
                  id="tipo_sensor"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedTipoSensor}
                  onChange={async (e) => {
                    const tipo = e.target.value as "MT" | "MA" | "ME" | "ACT";
                    setSelectedTipoSensor(tipo);
                    const newId = await generateUniqueIdModulo(tipo, entidadName);
                    if (tipo === "ACT") {
                      setActuatorData((prev) => ({
                        ...prev,
                        mqtt_topic: `actuator/${newId}`,
                        state_topic: `sensor/actuator/${newId}`,
                      }));
                    }
                    setModuloData(prev => ({
                      ...prev,
                      type_modulo: tipo === "ACT" ? actuatorTypeLabels[actuatorData.control_type] : tipoSensorMap[tipo],
                      id_modulo: newId,
                    }));
                  }}
                >
                  <option value="MT">MT - Sensor de Temperatura</option>
                  <option value="MA">MA - Sensor de Ambiente</option>
                  <option value="ME">ME - Sensor de Energía</option>
                  <option value="ACT">ACT - Actuador MQTT (Pulsador / Interruptor / Slider)</option>
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="id_modulo" className="text-[#64748b]">ID Hardware</Label>
                <Input id="id_modulo" value={moduloData.id_modulo} readOnly className="bg-muted" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type_modulo" className="text-[#64748b]">Tipo</Label>
                <Input id="type_modulo" value={moduloData.type_modulo} readOnly className="bg-muted" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="modulo" className="text-[#64748b]">Nombre del Módulo</Label>
              <Input id="modulo" placeholder={selectedTipoSensor === "ACT" || editingIsActuator ? "Ej. Bomba de riego / Luz sala" : "Ej. Sensor humedad sala"} value={moduloData.modulo} onChange={(e) => setModuloData({...moduloData, modulo: e.target.value})} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ubicacion" className="text-[#64748b]">Ubicación Específica</Label>
              <Input id="ubicacion" placeholder="Ej. Pasillo Norte" value={moduloData.ubicacion} onChange={(e) => setModuloData({...moduloData, ubicacion: e.target.value})} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="mod_host" className="text-[#64748b]">Host Asignado</Label>
              <Input id="mod_host" placeholder="Ej. 192.168.1.100" value={moduloData.host || "0.0.0.0"} onChange={(e) => setModuloData({...moduloData, host: e.target.value})} />
            </div>

            {((!editingModulo && selectedTipoSensor === "ACT") || (editingModulo && editingIsActuator)) && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-indigo-800">
                  Enlace MQTT del Actuador
                </p>

                <div className="space-y-1.5">
                  <Label htmlFor="control_type" className="text-[#475569]">Tipo de Control</Label>
                  <select
                    id="control_type"
                    className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1.5 text-sm"
                    value={actuatorData.control_type}
                    onChange={(e) => {
                      const nextType = e.target.value as ActuatorControlType;
                      setActuatorData((prev) => ({
                        ...prev,
                        control_type: nextType,
                        retain:
                          nextType === "pulsador"
                            ? false
                            : prev.control_type === "pulsador"
                              ? true
                              : (prev.retain ?? true),
                      }));
                      setModuloData((prev) => ({
                        ...prev,
                        type_modulo: actuatorTypeLabels[nextType],
                      }));
                    }}
                  >
                    <option value="pulsador">Pulsador (disparo momentáneo)</option>
                    <option value="interruptor">Interruptor (Encendido / Apagado)</option>
                    <option value="slider">Slider (Control numérico por rango)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="mqtt_topic" className="text-[#475569]">Topic Comando (Suscripción ESP32)</Label>
                    <Input
                      id="mqtt_topic"
                      value={actuatorData.mqtt_topic}
                      onChange={(e) => setActuatorData((prev) => ({ ...prev, mqtt_topic: e.target.value }))}
                      placeholder={`actuator/${moduloData.id_modulo}`}
                      className="bg-white font-mono text-xs"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="state_topic" className="text-[#475569]">Topic Estado (Publica ESP32)</Label>
                    <Input
                      id="state_topic"
                      value={actuatorData.state_topic ?? ""}
                      onChange={(e) => setActuatorData((prev) => ({ ...prev, state_topic: e.target.value }))}
                      placeholder={`sensor/actuator/${moduloData.id_modulo}`}
                      className="bg-white font-mono text-xs"
                    />
                  </div>
                </div>

                {actuatorData.control_type === "slider" && (
                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="act_min" className="text-xs text-[#475569]">Mín</Label>
                      <Input
                        id="act_min"
                        type="number"
                        value={actuatorData.min ?? 0}
                        onChange={(e) => setActuatorData((prev) => ({ ...prev, min: Number(e.target.value) }))}
                        className="bg-white text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="act_max" className="text-xs text-[#475569]">Máx</Label>
                      <Input
                        id="act_max"
                        type="number"
                        value={actuatorData.max ?? 100}
                        onChange={(e) => setActuatorData((prev) => ({ ...prev, max: Number(e.target.value) }))}
                        className="bg-white text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="act_step" className="text-xs text-[#475569]">Paso</Label>
                      <Input
                        id="act_step"
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={actuatorData.step ?? 1}
                        onChange={(e) => setActuatorData((prev) => ({ ...prev, step: Number(e.target.value) || 1 }))}
                        className="bg-white text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="act_unit" className="text-xs text-[#475569]">Unidad</Label>
                      <Input
                        id="act_unit"
                        value={actuatorData.unit ?? ""}
                        onChange={(e) => setActuatorData((prev) => ({ ...prev, unit: e.target.value }))}
                        placeholder="%"
                        className="bg-white text-xs"
                      />
                    </div>
                  </div>
                )}

                {actuatorData.control_type !== "pulsador" && (
                  <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(actuatorData.retain)}
                      onChange={(e) => setActuatorData((prev) => ({ ...prev, retain: e.target.checked }))}
                      className="h-4 w-4 accent-indigo-600"
                    />
                    Retener último mensaje en el broker MQTT (retain)
                  </label>
                )}

                <div className="rounded bg-slate-900 text-slate-100 p-2.5 text-[11px] font-mono overflow-x-auto">
                  <p className="text-slate-400 mb-1">Payload JSON que recibirá el ESP32:</p>
                  {actuatorData.control_type === "pulsador" && (
                    <code>{`{"type":"pulsador","action":"press","state":1,"ts":"..."}`}</code>
                  )}
                  {actuatorData.control_type === "interruptor" && (
                    <code>{`{"type":"interruptor","state":true,"ts":"..."}`}</code>
                  )}
                  {actuatorData.control_type === "slider" && (
                    <code>{`{"type":"slider","value":${actuatorData.min ?? 0},"min":${actuatorData.min ?? 0},"max":${actuatorData.max ?? 100},"unit":"${actuatorData.unit ?? ""}","ts":"..."}`}</code>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button type="submit" className="bg-[#00554f] hover:bg-[#004a45] text-white">
                {editingModulo ? "Guardar Cambios" : selectedTipoSensor === "ACT" ? "Guardar Actuador" : "Guardar Sensor"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
