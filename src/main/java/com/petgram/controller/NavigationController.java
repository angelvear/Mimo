package com.petgram.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class NavigationController {
    // Conserva los enlaces a fichas y el acceso directo de la PWA.
    @GetMapping("/adoptar.html")
    public String adoption() {
        return "forward:/index.html";
    }
}
