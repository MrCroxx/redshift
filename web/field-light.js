// Grazing light along upper edges separates the moving silhouettes from
// broken rock at tactical scale. Use the geometric normal so the normal
// map cannot sparkle as a tank turns. The gallery and inspection camera
// stay under the original studio and site lighting.
export function fieldLight(shader) {
  shader.vertexShader =
    'varying float fieldFill;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    fieldFill = 1.0-smoothstep(.051,.158,abs(projectionMatrix[0][0]));
  `,
    );
  shader.fragmentShader =
    'varying float fieldFill;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    float edgeAngle = 1. - abs(nonPerturbedNormal.z);
    float backlight = smoothstep(-.38,.51,dot(nonPerturbedNormal.xy,vec2(-.47,.88)));
    float plate = smoothstep(.02,.72,nonPerturbedNormal.y);
    vec3 skyEdge = vec3(.21,.27,.32)*backlight*edgeAngle*edgeAngle;
    vec3 sky = vec3(.023,.028,.037) * plate;
    // Pigment in the narrow identification bands would otherwise
    // disappear as their material is filtered to a few pixels.
    vec3 paint = diffuseColor.rgb - min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
    outgoingLight += fieldFill * (skyEdge + sky + diffuseColor.rgb*(.08+.53*plate) + paint*.79);
    #include <opaque_fragment>
  `,
    );
}
