/* Dependency + script manifest used by the boot loader in index.html. */
window.LW_LOADER = {
  three: [
    'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
    'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
    'https://unpkg.com/three@0.128.0/build/three.min.js'
  ],
  // Optional post-processing (bloom + grading). The game runs without it.
  post: [
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/shaders/CopyShader.js', 'https://unpkg.com/three@0.128.0/examples/js/shaders/CopyShader.js'],
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/shaders/LuminosityHighPassShader.js', 'https://unpkg.com/three@0.128.0/examples/js/shaders/LuminosityHighPassShader.js'],
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/EffectComposer.js', 'https://unpkg.com/three@0.128.0/examples/js/postprocessing/EffectComposer.js'],
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/RenderPass.js', 'https://unpkg.com/three@0.128.0/examples/js/postprocessing/RenderPass.js'],
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/ShaderPass.js', 'https://unpkg.com/three@0.128.0/examples/js/postprocessing/ShaderPass.js'],
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/UnrealBloomPass.js', 'https://unpkg.com/three@0.128.0/examples/js/postprocessing/UnrealBloomPass.js']
  ],
  game: [
    'js/audio.js',
    'js/collision.js',
    'js/effects.js',
    'js/characters.js',
    'js/city.js',
    'js/bank.js',
    'js/weapons.js',
    'js/player.js',
    'js/camera.js',
    'js/vehicles.js',
    'js/policeAI.js',
    'js/wantedSystem.js',
    'js/missions.js',
    'js/ui.js',
    'js/main.js'
  ]
};
