<template>
  <div class="home-page">
    <!-- Hero -->
    <section class="section pt-24 md:pt-32">
      <div class="content-container">
        <div class="max-w-2xl mx-auto text-center">
          <h1 class="page-title mb-3">Gad Gad</h1>
          <p class="text-xl md:text-2xl font-medium text-primary mb-4">
            Building <a href="https://www.thothcraft.com/" target="_blank" rel="noopener noreferrer" class="underline decoration-primary/40 underline-offset-4 hover:decoration-primary">Thothcraft</a>
          </p>
          <p class="body-text mb-2">
            Private, local-first AI for your home and devices.
          </p>
          <p class="text-sm text-text-tertiary mb-10">
            Ph.D. in Computer Science, Western University
          </p>
          <div class="flex flex-wrap items-center justify-center gap-3">
            <a href="https://www.thothcraft.com/" target="_blank" rel="noopener noreferrer" class="btn-primary">
              Visit Thothcraft
            </a>
            <button @click="showResumeModal = true" class="btn-secondary">
              Resume
            </button>
            <router-link to="/contact" class="btn-ghost">
              Contact
            </router-link>
          </div>
        </div>
      </div>
    </section>

    <!-- Thothcraft -->
    <section class="section bg-surface-hover/50 dark:bg-surface-hover-dark/30">
      <div class="content-container">
        <div class="max-w-2xl mx-auto">
          <h2 class="section-title text-center mb-4">Thothcraft</h2>
          <p class="body-text text-center mb-10">
            A private AI system that lives where you do. Your notes, devices, and context stay
            on your own hardware — no cloud lock-in, no data harvesting.
          </p>
          <div class="grid sm:grid-cols-3 gap-6">
            <div class="card card-hover text-center">
              <h3 class="font-semibold text-text-primary dark:text-text-primary-dark mb-2">Apps</h3>
              <p class="text-sm text-text-secondary dark:text-text-secondary-dark">
                Chat, notes, timeline, and tasks — on desktop, mobile, and web.
              </p>
            </div>
            <div class="card card-hover text-center">
              <h3 class="font-semibold text-text-primary dark:text-text-primary-dark mb-2">Devices</h3>
              <p class="text-sm text-text-secondary dark:text-text-secondary-dark">
                Room sensors, watch, earbuds, and necklace that give the AI real-world context.
              </p>
            </div>
            <div class="card card-hover text-center">
              <h3 class="font-semibold text-text-primary dark:text-text-primary-dark mb-2">Brain</h3>
              <p class="text-sm text-text-secondary dark:text-text-secondary-dark">
                The inference and memory layer running on your own edge or cloud.
              </p>
            </div>
          </div>
          <div class="flex flex-wrap justify-center gap-x-6 gap-y-2 mt-10 text-sm">
            <a href="https://www.thothcraft.com/" target="_blank" rel="noopener noreferrer" class="link">thothcraft.com</a>
            <a href="https://docs.thothcraft.com/" target="_blank" rel="noopener noreferrer" class="link">docs.thothcraft.com</a>
            <a href="https://get.thothcraft.com/" target="_blank" rel="noopener noreferrer" class="link">get.thothcraft.com</a>
          </div>
        </div>
      </div>
    </section>

    <!-- About -->
    <section class="section">
      <div class="content-container">
        <div class="max-w-2xl mx-auto">
          <h2 class="section-title text-center mb-8">About</h2>
          <div class="space-y-4 body-text">
            <p>
              I recently completed my Ph.D. in Computer Science at Western University, where I
              researched privacy-preserving machine learning — federated learning, differential
              privacy, and Wi-Fi sensing.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Research -->
    <section class="section bg-surface-hover/50 dark:bg-surface-hover-dark/30">
      <div class="content-container">
        <div class="max-w-3xl mx-auto">
          <h2 class="section-title text-center mb-10">Research</h2>
          <div class="grid sm:grid-cols-3 gap-6">
            <div class="card card-hover text-center">
              <h3 class="font-semibold text-text-primary dark:text-text-primary-dark mb-2">Wi-Fi Sensing</h3>
              <p class="text-sm text-text-secondary dark:text-text-secondary-dark">
                Occupancy, activity, and localization from commodity wireless hardware.
              </p>
            </div>
            <div class="card card-hover text-center">
              <h3 class="font-semibold text-text-primary dark:text-text-primary-dark mb-2">Private ML</h3>
              <p class="text-sm text-text-secondary dark:text-text-secondary-dark">
                Federated learning and differential privacy for bandwidth-constrained networks.
              </p>
            </div>
            <div class="card card-hover text-center">
              <h3 class="font-semibold text-text-primary dark:text-text-primary-dark mb-2">Private AI</h3>
              <p class="text-sm text-text-secondary dark:text-text-secondary-dark">
                Local-first assistants that keep context on your own devices.
              </p>
            </div>
          </div>
          <div class="text-center mt-10">
            <router-link to="/research" class="btn-ghost inline-flex items-center gap-2">
              More about my research
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
              </svg>
            </router-link>
          </div>
        </div>
      </div>
    </section>

    <!-- Resume PDF Modal -->
    <PdfViewer
      :is-open="showResumeModal"
      :pdf-url="RESUME_PDF_URL"
      title="Resume"
      @close="showResumeModal = false"
    />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import PdfViewer from '@/components/PdfViewer.vue'

const showResumeModal = ref(false)
const RESUME_PDF_URL = '/Gad_Gad_CV.pdf'
</script>
